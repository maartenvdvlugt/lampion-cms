/**
 * Search for visitors. The website makes one file per language with the text of every public page.
 * The browser of the visitor loads it when they start to search, and looks for the words itself.
 * So there is no search service, nothing extra to pay, and nobody sees what people look for.
 */
export { search, type Found, type Piece } from './search.ts';
export { searchText, type SearchPage } from './text.ts';
