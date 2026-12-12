import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { lazy, Suspense } from "react";
import { Route, Router, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { useMotionLocation, useMotionSearch } from "./lib/motion/usePageTransition";
import Home from "./routes/SiteRoutes";

// The admin panel is a separate chunk: public visitors never download it.
const AdminApp = lazy(() => import("./admin/AdminApp"));
const Admin = () => (
  <Suspense fallback={null}>
    <AdminApp />
  </Suspense>
);

// NOTE: About pages
// - When the app has many pages, lazy-load them instead of importing each one above:
//   `const Foo = lazy(() => import("./pages/Foo"))`, and wrap `<Switch>` in `<Suspense>`
// - A page imported above is fetched on every load, and Preview requests each source file
//   separately, so the number of requests grows with the number of pages

function AppRouter() {
  // make sure to consider if you need authentication for certain routes
  return (
    <Router hook={useMotionLocation} searchHook={useMotionSearch}>
      <Switch>
        <Route path={"/404"} component={NotFound} />
        <Route path={"/admin"} component={Admin} />
        <Route path={"/admin/*"} component={Admin} />
        <Route path={"/"} component={Home} />
        {/* Let the site's data-driven router resolve product, category, and company routes. */}
        <Route component={Home} />
      </Switch>
    </Router>
  );
}

// NOTE: About Theme
// - First choose a default theme according to your design style (dark or light bg), than change color palette in index.css
//   to keep consistent foreground/background color across components
// - If you want to make theme switchable, pass `switchable` ThemeProvider and use `useTheme` hook

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider
        defaultTheme="light"
        // switchable
      >
        <TooltipProvider>
          <Toaster />
          <AppRouter />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
