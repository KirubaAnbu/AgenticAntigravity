import xml.etree.ElementTree as ET
import requests
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def parse_release_notes():
    try:
        # Fetch the feed
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
        response = requests.get(FEED_URL, headers=headers, timeout=10)
        response.raise_for_status()
        xml_content = response.content
    except Exception as e:
        return {"error": f"Failed to fetch feed: {str(e)}"}

    try:
        # Parse Atom feed XML.
        # Atom namespaces are 'http://www.w3.org/2005/Atom'
        root = ET.fromstring(xml_content)
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        entries = []
        # Find all entry elements
        for entry in root.findall('atom:entry', ns):
            title_elem = entry.find('atom:title', ns)
            updated_elem = entry.find('atom:updated', ns)
            link_elem = entry.find('atom:link[@rel="alternate"]', ns)
            if link_elem is None:
                link_elem = entry.find('atom:link', ns)
            
            content_elem = entry.find('atom:content', ns)
            
            date_str = title_elem.text if title_elem is not None else "Unknown Date"
            raw_date = updated_elem.text if updated_elem is not None else ""
            link_url = link_elem.attrib.get('href', '') if link_elem is not None else ''
            
            content_html = content_elem.text if content_elem is not None else ""
            
            # Now parse content HTML using BeautifulSoup
            soup = BeautifulSoup(content_html, 'html.parser')
            
            # Split items by <h3> tags
            h3s = soup.find_all('h3')
            
            if not h3s:
                # No H3 tags found, treat the whole content as one general item
                plain_text = soup.get_text().strip()
                entries.append({
                    "date": date_str,
                    "raw_date": raw_date,
                    "type": "General",
                    "html_content": content_html,
                    "text_content": plain_text,
                    "url": link_url
                })
            else:
                # Iterate through h3 tags and collect content until the next h3
                for i in range(len(h3s)):
                    h3 = h3s[i]
                    note_type = h3.get_text().strip()
                    
                    # Gather siblings until the next h3 tag
                    siblings = []
                    curr = h3.next_sibling
                    next_h3 = h3s[i+1] if i + 1 < len(h3s) else None
                    while curr and curr != next_h3:
                        siblings.append(curr)
                        curr = curr.next_sibling
                    
                    # Construct HTML and plain text for the item
                    item_html = "".join(str(s) for s in siblings).strip()
                    item_soup = BeautifulSoup(item_html, 'html.parser')
                    item_text = item_soup.get_text().strip()
                    
                    # Link directly to the day's release notes section
                    item_url = link_url
                    
                    entries.append({
                        "date": date_str,
                        "raw_date": raw_date,
                        "type": note_type,
                        "html_content": item_html,
                        "text_content": item_text,
                        "url": item_url
                    })
        return entries
    except Exception as e:
        return {"error": f"Failed to parse feed: {str(e)}"}

@app.route('/')
def home():
    return render_template('index.html')

@app.route('/api/releases')
def releases_api():
    result = parse_release_notes()
    if isinstance(result, dict) and "error" in result:
        return jsonify(result), 500
    return jsonify(result)

if __name__ == '__main__':
    # Running locally on http://127.0.0.1:5000
    app.run(debug=True, host='127.0.0.1', port=5000)
