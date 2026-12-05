import { Routes } from '@angular/router';
import { DisplayComponent } from './pages/display/display.component';
import { ManageComponent } from './pages/manage/manage.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'sunspire' },
  { path: ':shopId/manage', component: ManageComponent },
  { path: ':shopId', component: DisplayComponent },
  { path: '**', redirectTo: 'sunspire' },
];
