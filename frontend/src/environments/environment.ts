// Production build. The Docker build replaces apiBaseUrl from the API_BASE_URL build argument.
export const environment = {
  production: true,
  apiBaseUrl: 'http://localhost:5000',
};
