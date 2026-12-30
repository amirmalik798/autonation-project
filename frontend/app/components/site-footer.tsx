import { BrandMark } from "./brand-mark";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-main">
        <div className="footer-brand-block">
          <BrandMark />
          <p>Vehicles and automotive support in Kigali.</p>
        </div>
        <div className="footer-column">
          <b>EXPLORE</b>
          <a href="/vehicles">Vehicle collection</a>
          <a href="/#services">Services</a>
          <a href="/#financing">Financing</a>
        </div>
        <div className="footer-column">
          <b>COMPANY</b>
          <a href="/#about">About AutoNation</a>
          <a href="/#contact">Contact</a>
          <a href="/#financing">Vehicle finance</a>
        </div>
        <div className="footer-column footer-location">
          <b>FIND US</b>
          <span>Kigali, Rwanda</span>
          <a href="/#contact">Send an enquiry <span aria-hidden="true">↗</span></a>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} AutoNation Rwanda. All rights reserved.</span>
        <a href="#main-content" className="footer-back-top">Back to top ↑</a>
      </div>
    </footer>
  );
}
