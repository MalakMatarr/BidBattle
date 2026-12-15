
const auctionList = document.getElementById('auction-list');
const auctionMessage = document.getElementById('auction-message');
const resultsCount = document.getElementById('results-count');
const pagination = document.getElementById('pagination');

const searchInput = document.getElementById('search-input');
const categoryFilter = document.getElementById('category-filter');
const priceFilter = document.getElementById('price-filter');

let currentPage = 1;
const pageLimit = 10;
let totalPages = 1;
let allAuctions = [];
let searchTimeout;

async function fetchAuctions() {
    auctionMessage.textContent = 'Loading auctions...';
    auctionList.innerHTML = '';
    pagination.innerHTML = '';

    const params = new URLSearchParams({
        page: currentPage,
        limit: pageLimit
    });

    if (searchInput.value.trim()) {
        params.set('search', searchInput.value.trim());
    }

    if (categoryFilter.value) {
        params.set('category', categoryFilter.value);
    }

    if (priceFilter.value !== '') {
        params.set('maxPrice', priceFilter.value);
    }

    try {
        const response = await fetch(`/api/auctions?${params}`);

        if (!response.ok) {
            throw new Error('Unable to retrieve auctions.');
        }

        const data = await response.json();

        allAuctions = data.auctions;
        totalPages = data.totalPages;

        populateCategories(data.categories);
        displayAuctions(data.total);
        displayPagination();

    } catch (error) {
        auctionMessage.textContent =
            'Something went wrong while loading auctions. Please try again.';

        resultsCount.textContent = '';
        console.error('Auction loading error:', error);
    }
}

function populateCategories(categories) {
    const selectedCategory = categoryFilter.value;

    categoryFilter.innerHTML = '<option value="">All categories</option>';

    categories.forEach(category => {
        const option = document.createElement('option');
        option.value = category;
        option.textContent = category;
        categoryFilter.appendChild(option);
    });

    categoryFilter.value = selectedCategory;
}

function displayAuctions(total) {
    auctionList.innerHTML = '';

    resultsCount.textContent = `${total} auction(s) found`;

    if (allAuctions.length === 0) {
        auctionMessage.textContent =
            'No auctions match your search. Try changing your filters.';
        return;
    }

    auctionMessage.textContent = '';

    allAuctions.forEach(auction => {
        const card = document.createElement('article');
        card.className = 'auction-card';

        const formattedPrice = Number(auction.current_price)
            .toLocaleString('en-MY', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            });

        const formattedDeadline = new Date(
            auction.end_time.replace(' ', 'T')
        ).toLocaleString('en-MY', {
            dateStyle: 'medium',
            timeStyle: 'short'
        });

        card.innerHTML = `
        <div class="auction-image">
            ${
                auction.image_path
                    ? `<img src="${escapeHTML(auction.image_path)}" alt="${escapeHTML(auction.title)}">`
                    : 'No product image'
            }
        </div>

            <div class="auction-content">
                <span class="auction-category">
                    ${escapeHTML(auction.category || 'Uncategorized')}
                </span>
                <span class="auction-status">
                    ${escapeHTML(
                        auction.effective_status.charAt(0).toUpperCase() +
                        auction.effective_status.slice(1)
                    )}
                </span>

                <h3>${escapeHTML(auction.title)}</h3>

                <p class="auction-description">
                    ${escapeHTML(auction.description || 'No description available.')}
                </p>

                <div class="auction-price-row">
                    <div>
                        <span class="price-label">Current price</span>
                        <span class="price-value">
                            RM ${formattedPrice}
                        </span>
                    </div>

                    <span class="bid-count">
                        ${Number(auction.bid_count)} bid(s)
                    </span>
                </div>

                <div class="auction-footer">
                    <span>Ends ${escapeHTML(formattedDeadline)}</span>

                    <a
                        href="auction-details.html?id=${encodeURIComponent(auction.auction_id)}"
                        class="btn btn-primary"
                    >
                        View Auction
                    </a>
                </div>
            </div>
        `;

        auctionList.appendChild(card);
    });
}

function displayPagination() {
    pagination.innerHTML = '';

    if (totalPages <= 1) {
        return;
    }

    const previousButton = document.createElement('button');
    previousButton.textContent = 'Previous';
    previousButton.disabled = currentPage === 1;

    previousButton.addEventListener('click', () => {
        currentPage--;
        fetchAuctions();
    });

    pagination.appendChild(previousButton);

    for (let page = 1; page <= totalPages; page++) {
        const button = document.createElement('button');

        button.textContent = page;
        button.classList.toggle('active', page === currentPage);

        button.addEventListener('click', () => {
            currentPage = page;
            fetchAuctions();
        });

        pagination.appendChild(button);
    }

    const nextButton = document.createElement('button');
    nextButton.textContent = 'Next';
    nextButton.disabled = currentPage === totalPages;

    nextButton.addEventListener('click', () => {
        currentPage++;
        fetchAuctions();
    });

    pagination.appendChild(nextButton);
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}

searchInput.addEventListener('input', () => {
    clearTimeout(searchTimeout);

    searchTimeout = setTimeout(() => {
        currentPage = 1;
        fetchAuctions();
    }, 300);
});

categoryFilter.addEventListener('change', () => {
    currentPage = 1;
    fetchAuctions();
});

priceFilter.addEventListener('input', () => {
    currentPage = 1;
    fetchAuctions();
});

fetchAuctions();
