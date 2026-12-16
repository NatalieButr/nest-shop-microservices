// Runs before every spec file (angular.json → test → setupFiles).
// CartService reads localStorage when it is created: no test may see another test's cart.
beforeEach(() => localStorage.clear());
