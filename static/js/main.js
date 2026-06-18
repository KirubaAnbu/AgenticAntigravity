// Global State
let releases = [];
let filteredReleases = [];
let activeFilter = 'all';
let activeSort = 'newest';
let selectedRelease = null;

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const refreshIcon = document.getElementById('refresh-icon');
const searchInput = document.getElementById('search-input');
const typeFilters = document.getElementById('type-filters');
const sortSelect = document.getElementById('sort-select');
const statusText = document.getElementById('status-text');
const statusIndicator = document.querySelector('.status-indicator');

// States
const loadingState = document.getElementById('loading-state');
const errorState = document.getElementById('error-state');
const errorMessage = document.getElementById('error-message');
const emptyState = document.getElementById('empty-state');
const releasesStream = document.getElementById('releases-stream');

// Stats
const statTotal = document.getElementById('stat-total');
const statFeatures = document.getElementById('stat-features');
const statAnnouncements = document.getElementById('stat-announcements');
const statIssues = document.getElementById('stat-issues');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const modalCloseBtn = document.getElementById('modal-close-btn');
const modalCancelBtn = document.getElementById('modal-cancel-btn');
const previewTypeTag = document.getElementById('preview-type-tag');
const previewDateTag = document.getElementById('preview-date-tag');
const previewTextSnippet = document.getElementById('preview-text-snippet');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCounter = document.getElementById('char-counter');
const suggestTweetBtn = document.getElementById('suggest-tweet-btn');
const liveTweetPreview = document.getElementById('live-tweet-preview');
const publishTweetBtn = document.getElementById('publish-tweet-btn');
const copyTweetBtn = document.getElementById('copy-tweet-btn');

// Toast
const toast = document.getElementById('toast');
const toastMessage = document.getElementById('toast-message');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    fetchReleases();
    setupEventListeners();
});

// Event Listeners
function setupEventListeners() {
    // Refresh button
    refreshBtn.addEventListener('click', fetchReleases);

    // Search input
    searchInput.addEventListener('input', filterAndRender);

    // Filter Chips
    typeFilters.addEventListener('click', (e) => {
        const chip = e.target.closest('.chip');
        if (!chip) return;

        // Toggle active class
        document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');

        activeFilter = chip.dataset.type;
        filterAndRender();
    });

    // Sort select
    sortSelect.addEventListener('change', (e) => {
        activeSort = e.target.value;
        filterAndRender();
    });

    // Modal close
    modalCloseBtn.addEventListener('click', closeTweetModal);
    modalCancelBtn.addEventListener('click', closeTweetModal);
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) closeTweetModal();
    });

    // Tweet editing sync
    tweetTextarea.addEventListener('input', updateTweetPreview);

    // Auto-generate tweet draft
    suggestTweetBtn.addEventListener('click', generateTweetDraft);

    // Publish tweet (open intent)
    publishTweetBtn.addEventListener('click', publishTweet);

    // Copy tweet draft
    copyTweetBtn.addEventListener('click', copyTweetDraft);
}

// Fetch Release Notes from API
async function fetchReleases() {
    showLoading(true);
    updateStatus('fetching', 'Fetching release notes...');

    try {
        const response = await fetch('/api/releases');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        
        if (data.error) {
            throw new Error(data.error);
        }

        releases = data;
        updateStatus('active', `Last updated: ${new Date().toLocaleTimeString()}`);
        updateStats();
        filterAndRender();
        showLoading(false);
    } catch (error) {
        console.error('Error fetching release notes:', error);
        updateStatus('inactive', 'Failed to fetch updates');
        showError(error.message);
        showLoading(false);
    }
}

// Show/Hide Loading UI
function showLoading(isLoading) {
    if (isLoading) {
        loadingState.classList.remove('hidden');
        releasesStream.classList.add('hidden');
        errorState.classList.add('hidden');
        emptyState.classList.add('hidden');
        refreshIcon.classList.add('spinning');
        refreshBtn.disabled = true;
    } else {
        loadingState.classList.add('hidden');
        refreshIcon.classList.remove('spinning');
        refreshBtn.disabled = false;
    }
}

// Show Error UI
function showError(msg) {
    errorMessage.textContent = msg || 'An unknown error occurred while fetching the release feed.';
    errorState.classList.remove('hidden');
    releasesStream.classList.add('hidden');
    emptyState.classList.add('hidden');
}

// Update Feed Connection Status
function updateStatus(state, text) {
    statusText.textContent = text;
    statusIndicator.className = 'status-indicator';
    
    if (state === 'active') {
        statusIndicator.classList.add('active');
    } else if (state === 'fetching') {
        statusIndicator.classList.add('loading');
    }
    // Inactive is handled by default class
}

// Calculate Stats from Feed
function updateStats() {
    statTotal.textContent = releases.length;
    
    const featuresCount = releases.filter(r => r.type.toLowerCase() === 'feature').length;
    const announcementsCount = releases.filter(r => r.type.toLowerCase() === 'announcement').length;
    const issuesCount = releases.filter(r => {
        const type = r.type.toLowerCase();
        return type === 'issue' || type === 'deprecation' || type === 'fixed' || type === 'fix';
    }).length;

    statFeatures.textContent = featuresCount;
    statAnnouncements.textContent = announcementsCount;
    statIssues.textContent = issuesCount;
}

// Filter and Sort Releases locally
function filterAndRender() {
    const searchQuery = searchInput.value.toLowerCase().trim();

    // 1. Filter
    filteredReleases = releases.filter(release => {
        // Type matching
        const typeMatch = activeFilter === 'all' || 
            (activeFilter === 'feature' && release.type.toLowerCase() === 'feature') ||
            (activeFilter === 'announcement' && release.type.toLowerCase() === 'announcement') ||
            (activeFilter === 'issue' && release.type.toLowerCase() === 'issue') ||
            (activeFilter === 'deprecation' && release.type.toLowerCase() === 'deprecation') ||
            (activeFilter === 'other' && !['feature', 'announcement', 'issue', 'deprecation'].includes(release.type.toLowerCase()));

        // Search query matching
        const searchMatch = !searchQuery || 
            release.type.toLowerCase().includes(searchQuery) ||
            release.date.toLowerCase().includes(searchQuery) ||
            release.text_content.toLowerCase().includes(searchQuery);

        return typeMatch && searchMatch;
    });

    // 2. Sort
    filteredReleases.sort((a, b) => {
        const dateA = new Date(a.raw_date || a.date);
        const dateB = new Date(b.raw_date || b.date);
        
        return activeSort === 'newest' ? dateB - dateA : dateA - dateB;
    });

    // 3. Render
    renderReleases();
}

// Render release cards in the feed
function renderReleases() {
    releasesStream.innerHTML = '';
    
    if (filteredReleases.length === 0) {
        if (releases.length === 0) {
            // Truly empty feed (unlikely)
            emptyState.querySelector('h2').textContent = "No data available";
            emptyState.querySelector('p').textContent = "The BigQuery release notes feed seems to be empty.";
        } else {
            // Search filters yielded nothing
            emptyState.querySelector('h2').textContent = "No matches found";
            emptyState.querySelector('p').textContent = "Try widening your search terms or selecting a different type filter.";
        }
        emptyState.classList.remove('hidden');
        releasesStream.classList.add('hidden');
        return;
    }

    emptyState.classList.add('hidden');
    releasesStream.classList.remove('hidden');

    filteredReleases.forEach((release, index) => {
        const card = document.createElement('article');
        const typeClass = `type-${release.type.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
        const badgeClass = `badge-${['feature', 'announcement', 'issue', 'deprecation'].includes(release.type.toLowerCase()) ? release.type.toLowerCase() : 'other'}`;
        
        card.className = `release-card glass-panel ${typeClass}`;
        card.style.animationDelay = `${index * 0.05}s`; // Staggered loading animation
        
        card.innerHTML = `
            <div class="release-card-header">
                <div class="card-meta">
                    <span class="badge ${badgeClass}">${release.type}</span>
                    <span class="release-date">
                        <i class="fa-regular fa-calendar"></i> ${release.date}
                    </span>
                </div>
                <div class="card-actions">
                    <a href="${release.url}" target="_blank" class="action-btn" title="View official doc">
                        <i class="fa-solid fa-arrow-up-right-from-square"></i>
                    </a>
                    <button class="action-btn share-tw" title="Share on Twitter / X">
                        <i class="fa-brands fa-x-twitter"></i>
                    </button>
                </div>
            </div>
            <div class="release-card-body">
                ${release.html_content}
            </div>
        `;

        // Bind the Tweet share action
        card.querySelector('.share-tw').addEventListener('click', () => {
            openTweetModal(release);
        });

        releasesStream.appendChild(card);
    });
}

// Open Tweet Composer Modal
function openTweetModal(release) {
    selectedRelease = release;
    
    // Fill in values
    previewTypeTag.textContent = release.type;
    previewTypeTag.className = `preview-tag badge-${['feature', 'announcement', 'issue', 'deprecation'].includes(release.type.toLowerCase()) ? release.type.toLowerCase() : 'other'}`;
    previewDateTag.textContent = release.date;
    previewTextSnippet.textContent = release.text_content;

    // Generate initial tweet draft
    generateTweetDraft();

    // Show modal
    tweetModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden'; // Lock background scrolling
}

// Close Tweet Composer Modal
function closeTweetModal() {
    tweetModal.classList.add('hidden');
    document.body.style.overflow = ''; // Restore background scrolling
    selectedRelease = null;
}

// Generate Twitter Draft based on selected release
function generateTweetDraft() {
    if (!selectedRelease) return;

    const typePrefix = {
        'feature': '🚀 New BigQuery Feature!',
        'announcement': '📢 BigQuery Announcement:',
        'issue': '⚠️ BigQuery Issue Alert:',
        'deprecation': '🛑 BigQuery Deprecation:',
        'fixed': '🛠️ BigQuery Fix:'
    };

    const prefix = typePrefix[selectedRelease.type.toLowerCase()] || '📊 BigQuery Update:';
    
    // Shorten the description to fit Twitter's limit
    // We need space for prefix, date, links, hashtags.
    // 280 chars total.
    let cleanText = selectedRelease.text_content
        .replace(/\s+/g, ' ') // Collapse multiple spaces
        .replace(/`([^`]+)`/g, '$1') // Remove markdown code backticks
        .trim();

    // Max length for the snippet body inside the tweet
    const maxSnippetLength = 150;
    if (cleanText.length > maxSnippetLength) {
        cleanText = cleanText.substring(0, maxSnippetLength) + '...';
    }

    const docUrl = selectedRelease.url || 'https://cloud.google.com/bigquery/docs/release-notes';
    
    // Assemble tweet
    const draft = `${prefix}\n\n"${cleanText}"\n\nDetails: ${docUrl}\n#GoogleCloud #BigQuery`;
    
    tweetTextarea.value = draft;
    updateTweetPreview();
}

// Update live X card preview and char counter
function updateTweetPreview() {
    const text = tweetTextarea.value;
    const len = text.length;
    
    charCounter.textContent = `${len} / 280`;
    
    // Apply styling alerts for limits
    if (len > 280) {
        charCounter.className = 'char-counter danger';
        publishTweetBtn.disabled = true;
    } else if (len > 250) {
        charCounter.className = 'char-counter warning';
        publishTweetBtn.disabled = false;
    } else {
        charCounter.className = 'char-counter';
        publishTweetBtn.disabled = false;
    }

    // Render Preview
    if (len === 0) {
        liveTweetPreview.innerHTML = '<span style="color:#71767b">Start writing to preview...</span>';
    } else {
        // Convert URLs to highlighted text in preview
        let previewHtml = escapeHtml(text)
            .replace(/(https?:\/\/[^\s]+)/g, '<span style="color:#1d9bf0">$1</span>')
            .replace(/(#[a-zA-Z0-9_]+)/g, '<span style="color:#1d9bf0">$1</span>');
        
        liveTweetPreview.innerHTML = previewHtml;
    }
}

// Helper to escape HTML characters
function escapeHtml(unsafe) {
    return unsafe
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;")
         .replace(/'/g, "&#039;");
}

// Publish Tweet via Twitter Web Intent
function publishTweet() {
    const text = tweetTextarea.value;
    if (text.length > 280) {
        showToast('Tweet exceeds the 280 character limit!');
        return;
    }

    const encodedText = encodeURIComponent(text);
    const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
    
    window.open(twitterIntentUrl, '_blank');
    closeTweetModal();
    showToast('Redirected to X / Twitter! Check your new tab.');
}

// Copy Tweet Draft to clipboard
function copyTweetDraft() {
    const text = tweetTextarea.value;
    if (!text) return;
    
    navigator.clipboard.writeText(text).then(() => {
        showToast('Draft copied to clipboard!');
    }).catch(err => {
        console.error('Could not copy text: ', err);
        // Fallback for older browsers
        const textarea = document.createElement('textarea');
        textarea.value = text;
        document.body.appendChild(textarea);
        textarea.select();
        try {
            document.execCommand('copy');
            showToast('Draft copied to clipboard!');
        } catch (e) {
            showToast('Failed to copy draft.');
        }
        document.body.removeChild(textarea);
    });
}

// Custom Toast notification
function showToast(message) {
    toastMessage.textContent = message;
    toast.classList.remove('hidden');
    
    setTimeout(() => {
        toast.classList.add('hidden');
    }, 4000);
}
