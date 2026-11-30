import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'patients' },
  {
    path: 'patients',
    title: 'Patients',
    loadComponent: () => import('./features/patients/list/patient-list').then((m) => m.PatientList),
  },
  {
    path: 'patients/new',
    title: 'New patient',
    loadComponent: () => import('./features/patients/form/patient-form').then((m) => m.PatientForm),
  },
  {
    path: 'patients/import',
    title: 'Batch import',
    loadComponent: () => import('./features/patients/import/patient-import').then((m) => m.PatientImport),
  },
  {
    path: 'patients/:id',
    title: 'Patient',
    loadComponent: () => import('./features/patients/detail/patient-detail').then((m) => m.PatientDetail),
  },
  {
    path: 'patients/:id/edit',
    title: 'Edit patient',
    loadComponent: () => import('./features/patients/form/patient-form').then((m) => m.PatientForm),
  },
  { path: '**', title: 'Not found', loadComponent: () => import('./pages/not-found').then((m) => m.NotFound) },
];
