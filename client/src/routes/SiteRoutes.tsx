import { Suspense, type ReactNode } from "react";
import { Redirect, Route, Switch } from "wouter";
import { Shell } from "@/components/layout/Shell";
import { AboutPage } from "@/pages/About/AboutPage";
import { CareersPage } from "@/pages/Careers/CareersPage";
import { ContactPage } from "@/pages/Contact/ContactPage";
import { HomePage } from "@/pages/Home/HomePage";
import { LegalPage } from "@/pages/Legal/LegalPage";
// Styles of the separately loaded pages (cataloguePages.ts). They stay in the
// main stylesheet, in this order, so no rule changes which one wins.
import "@/pages/Photos/PhotosPage.css";
import "@/pages/NotFound/NotFound.css";
import "@/pages/ProductDetail/ProductDetail.css";
import "@/components/ProductCard.css";
import "@/pages/Products/ProductsPage.css";
import { QuotePage } from "@/pages/Quote/QuotePage";
import { RequestStatusPage } from "@/pages/RequestStatus/RequestStatusPage";
import { TrackPage } from "@/pages/RequestStatus/TrackPage";
import { ReviewsPage } from "@/pages/Reviews/ReviewsPage";
import { cataloguePages, loadCatalogue } from "@/routes/catalogueLoader";

/** A page from cataloguePages.ts. It has normally loaded before we get here. */
function Catalogue({ children }: { children: (pages: typeof import("./cataloguePages")) => ReactNode }) {
  const pages = cataloguePages();
  if (!pages) throw loadCatalogue();
  return children(pages);
}
const inCatalogue = (children: (pages: typeof import("./cataloguePages")) => ReactNode) => (
  <Suspense fallback={null}>
    <Catalogue>{children}</Catalogue>
  </Suspense>
);

export default function Home() {
  return (
    <Shell>
      <Switch>
        <Route path="/" component={HomePage} />
        <Route path="/products">{() => inCatalogue(c => <c.ProductsPage />)}</Route>
        <Route path="/products/:slug">
          {p => inCatalogue(c => <c.ProductDetail slug={p.slug} />)}
        </Route>
        <Route path="/category/:slug">
          {p => inCatalogue(c => <c.CategoryRoute slug={p.slug} />)}
        </Route>
        <Route path="/about" component={AboutPage} />
        <Route path="/photos">{() => inCatalogue(c => <c.PhotosPage />)}</Route>
        <Route path="/reviews" component={ReviewsPage} />
        <Route path="/careers" component={CareersPage} />
        <Route path="/contact" component={ContactPage} />
        <Route path="/track" component={TrackPage} />
        <Route path="/request/:token">
          {p => <RequestStatusPage token={p.token} />}
        </Route>
        <Route path="/quote/:token">{p => <QuotePage token={p.token} />}</Route>
        <Route path="/site-map">{() => inCatalogue(c => <c.SiteMap />)}</Route>
        <Route path="/privacy-policy">
          <Redirect to="/terms" replace />
        </Route>
        <Route path="/terms" component={LegalPage} />
        <Route>{() => inCatalogue(c => <c.LegacyRedirect />)}</Route>
      </Switch>
    </Shell>
  );
}
