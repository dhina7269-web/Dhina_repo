import { Route, Switch } from "wouter";
import { Shell } from "@/components/layout/Shell";
import { AboutPage } from "@/pages/About/AboutPage";
import { CareersPage } from "@/pages/Careers/CareersPage";
import { ContactPage } from "@/pages/Contact/ContactPage";
import { HomePage } from "@/pages/Home/HomePage";
import { LegalPage } from "@/pages/Legal/LegalPage";
import { PhotosPage } from "@/pages/Photos/PhotosPage";
import { ProductDetail } from "@/pages/ProductDetail/ProductDetail";
import { CategoryRoute } from "@/pages/Products/CategoryRoute";
import { ProductsPage } from "@/pages/Products/ProductsPage";
import { RequestStatusPage } from "@/pages/RequestStatus/RequestStatusPage";
import { ReviewsPage } from "@/pages/Reviews/ReviewsPage";
import { SiteMap } from "@/pages/SiteMap/SiteMap";
import { LegacyRedirect } from "@/routes/LegacyRedirect";

export default function Home() {
  return (
    <Shell>
      <Switch>
        <Route path="/" component={HomePage} />
        <Route path="/products">{() => <ProductsPage />}</Route>
        <Route path="/products/:slug">
          {p => <ProductDetail slug={p.slug} />}
        </Route>
        <Route path="/category/:slug">
          {p => <CategoryRoute slug={p.slug} />}
        </Route>
        <Route path="/about" component={AboutPage} />
        <Route path="/photos" component={PhotosPage} />
        <Route path="/reviews" component={ReviewsPage} />
        <Route path="/careers" component={CareersPage} />
        <Route path="/contact" component={ContactPage} />
        <Route path="/request/:token">
          {p => <RequestStatusPage token={p.token} />}
        </Route>
        <Route path="/site-map" component={SiteMap} />
        <Route path="/privacy-policy">
          <LegalPage />
        </Route>
        <Route path="/terms">
          <LegalPage terms />
        </Route>
        <Route component={LegacyRedirect} />
      </Switch>
    </Shell>
  );
}
