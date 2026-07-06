import { searchHadiths, SearchResult } from "../api/hadith";

const DEBOUNCE_MS = 200;
let debounceHandle: number | undefined;
let currentRequestId = 0;

export function renderSearchBar(container: HTMLElement, onResults: (results: SearchResult[]) => void) {
  container.innerHTML = `
    <div class="relative w-full max-w-2xl mx-auto">
      <div class="flex border border-gray-300 dark:border-gray-700 rounded-lg overflow-hidden shadow-sm focus-within:ring-2 focus-within:ring-blue-500 bg-white dark:bg-gray-800">
        <select id="book-select" class="bg-gray-50 dark:bg-gray-700 border-none outline-none py-2 px-3 text-sm text-gray-700 dark:text-gray-200">
          <option value="">All Books</option>
          <!-- Will be populated dynamically -->
        </select>
        <input 
          id="search-input" 
          type="text" 
          placeholder="Search hadiths (English or Bangla)..." 
          class="w-full py-3 px-4 border-none outline-none bg-transparent text-gray-900 dark:text-gray-100"
        />
        <button class="bg-blue-600 text-white px-5 hover:bg-blue-700 transition-colors">Search</button>
      </div>
    </div>
  `;

  const input = container.querySelector<HTMLInputElement>("#search-input");
  const select = container.querySelector<HTMLSelectElement>("#book-select");

  if (!input || !select) return;

  const performSearch = () => {
    const value = input.value.trim();
    if (!value) {
      onResults([]);
      return;
    }

    const bookId = select.value ? parseInt(select.value, 10) : undefined;

    clearTimeout(debounceHandle);
    debounceHandle = window.setTimeout(async () => {
      const requestId = ++currentRequestId;
      try {
        const results = await searchHadiths({ 
          query: value, 
          book_id: bookId,
          limit: 20, 
          offset: 0 
        });
        
        if (requestId !== currentRequestId) return;
        onResults(results);
      } catch (err) {
        console.error("Search failed:", err);
      }
    }, DEBOUNCE_MS);
  };

  input.addEventListener("input", performSearch);
  select.addEventListener("change", performSearch);
}
