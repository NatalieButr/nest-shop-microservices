import { Routes } from '@angular/router';
import { CatalogPage } from './pages/catalog/catalog.page';

/** Mounted at '' by app.routes.ts; the whole feature is one lazy chunk. */
export const CATALOG_ROUTES: Routes = [
  { path: '', title: 'Catalog · nest shop', component: CatalogPage },
];
