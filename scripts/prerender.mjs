import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import { PAGE_SEO, categorySeo, oldPageRedirects, productSeo, sharedNames } from '../shared/seo.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// "Publish changes" builds into a side folder and swaps it in when done, so
// the live site never serves a half-built folder; it passes that folder here.
const out = process.env.PRERENDER_OUT ? path.resolve(process.env.PRERENDER_OUT) : path.join(root, 'dist/public');
const products = JSON.parse(fs.readFileSync(path.join(root, 'client/src/data/products.json'), 'utf8'));
const legacyRedirects = JSON.parse(fs.readFileSync(path.join(root, 'client/src/data/legacy-redirects.json'), 'utf8'));
const photoTiles = JSON.parse(fs.readFileSync(path.join(root, 'client/src/data/photos.json'), 'utf8'));
const featuredImages = JSON.parse(fs.readFileSync(path.join(root, 'client/src/data/home-featured.json'), 'utf8'));
const slug = (value) => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const esc = (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// The site's public address: SITE_URL in .env. Same rule as shared/siteOrigin.ts.
const FALLBACK_ORIGIN = 'https://www.orangeindia.co.in';
const origin = (() => {
  const value = (process.env.SITE_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[^/]+$/i.test(value) && !/\/\/(localhost|127\.0\.0\.1|\[::1\])(:|$)/i.test(value)) return value;
  console.warn(`SITE_URL ${value ? `(${value}) is not a public address` : 'is not set'}; using ${FALLBACK_ORIGIN} for canonical links, the sitemap and robots.txt.`);
  return FALLBACK_ORIGIN;
})();
const imageUrl = (name) => name ? `/images/${path.parse(name).name}.webp` : '';
const productPath = (product, index) => `/products/${product.slug || `${slug(product.name)}-${index + 1}`}`;
const categories = [...new Map(products.map((product) => [product.category, product])).entries()]
  .map(([name, product]) => ({ name, slug: slug(name), description: product.categoryDescription || `Browse ${name} products from Oprl Biosciences.`, items: products.filter((item) => item.category === name) }));
const categoryPath = (category) => `/category/${slug(category)}`;

// Titles and descriptions: shared/seo.mjs, the same ones the site sets in the browser.
const pages = [
  { path: '/', ...PAGE_SEO['/'], kind: 'home' },
  { path: '/about', ...PAGE_SEO['/about'], kind: 'about' },
  { path: '/products', ...PAGE_SEO['/products'], kind: 'catalogue' },
  { path: '/photos', ...PAGE_SEO['/photos'], kind: 'photos' },
  { path: '/reviews', ...PAGE_SEO['/reviews'], kind: 'reviews' },
  { path: '/careers', ...PAGE_SEO['/careers'], kind: 'careers' },
  { path: '/contact', ...PAGE_SEO['/contact'], kind: 'contact' },
  { path: '/track', ...PAGE_SEO['/track'], kind: 'track' },
  { path: '/site-map', ...PAGE_SEO['/site-map'], kind: 'site-map' },
  { path: '/terms', ...PAGE_SEO['/terms'], kind: 'terms' },
];
const sku = (product) => product.additional?.find((item) => /item code/i.test(item))?.split(':').slice(1).join(':').trim() || product.specs?.find(([key]) => /model name|catalog|cat\.\s*no/i.test(key))?.[1] || '';
const takenNames = sharedNames(products);

const routeRecords = [
  ...pages,
  ...categories.map((category) => ({ path: categoryPath(category.name), ...categorySeo(category.name, category.description), kind: 'category', category })),
  ...products.map((product, index) => ({
    path: productPath(product, index),
    // Admin-editable SEO overrides win; otherwise the usual generated values.
    ...productSeo(product, sku(product), takenNames),
    kind: 'product', product, index,
  })),
];

// Contact details and jobs as published from the admin panel.
const settings = JSON.parse(fs.readFileSync(path.join(root, 'client/src/data/settings.json'), 'utf8'));
const jobs = JSON.parse(fs.readFileSync(path.join(root, 'client/src/data/jobs.json'), 'utf8'));
const telHref = `tel:${(settings.phoneIntl || settings.phone || '').replace(/[^+\d]/g, '')}`;
const phoneLink = settings.phone ? `<a href="${telHref}">${esc(settings.phone)}</a>` : '';
const reviews = JSON.parse(fs.readFileSync(path.join(root, 'client/src/data/reviews.json'), 'utf8'));

const cardImages = JSON.parse(fs.readFileSync(path.join(root, 'client/src/data/card-images.json'), 'utf8'));
const ownImages = (product) => product.images?.length ? product.images : (product.mainImage ? [product.mainImage] : []);
const cardImage = (product) => { const pick = cardImages[String(product.id ?? products.indexOf(product) + 1)]; return pick && ownImages(product).includes(pick) ? pick : product.mainImage; };
const sourceImages = (product) => { const own = ownImages(product); const first = cardImage(product); return first && own.includes(first) ? [first, ...own.filter((img) => img !== first)] : own; };
const brand = (product) => product.specs?.find(([key]) => /brand/i.test(key))?.[1] || '';
const price = (product) => product.price?.trim() ? `Approx. Rs ${product.price} / ${product.unit || 'unit'}` : 'Ask for Price';
const productCard = (product, index) => `<article class="product-card"><a class="product-visual" href="${productPath(product, index)}">${cardImage(product) ? `<img src="${imageUrl(cardImage(product))}" alt="${esc(product.name)}" loading="lazy">` : '<span class="product-placeholder">Image available on request</span>'}<span class="tag">${esc(product.category)}</span></a><div class="product-copy">${brand(product) ? `<div class="product-brand">${esc(brand(product))}</div>` : ''}<a class="product-name" href="${productPath(product, index)}">${esc(product.name)}</a><div class="product-meta">${sku(product) ? `<span>${esc(sku(product))}</span>` : ''}<span>${esc(price(product))}</span></div><a class="text-link" href="${productPath(product, index)}">View product</a></div></article>`;
const categoryLinks = () => `<div class="category-links">${categories.map((category) => `<a href="${categoryPath(category.name)}">${esc(category.name)} <span>${category.items.length}</span></a>`).join('')}</div>`;
const intro = (eyebrow, title, description) => `<section class="page-intro wrap"><div class="eyebrow"><span></span>${esc(eyebrow)}</div><h1>${esc(title)}</h1><p>${esc(description)}</p></section>`;
const quoteForm = (job = false) => `<form class="enquiry-form"><label>Full name<input name="name" required></label><label>Mobile number<input name="phone" type="tel" required></label><label>Email address<input name="email" type="email" required></label>${job ? '<label>Covering letter<textarea name="cover" required></textarea></label><label>Attach your resume<input name="resume" type="file" required accept=".jpg,.jpeg,.bmp,.gif,.png,.txt,.doc,.docx,.pdf,.xls,.odt,.xlsx"></label>' : '<label>Describe your requirements<textarea name="description" required></textarea></label>'}<button type="submit">${job ? 'Submit application' : 'Send enquiry'}</button></form>`;

const homeTexts = JSON.parse(fs.readFileSync(path.join(root, 'client/src/data/home-content.json'), 'utf8')).desktop?.texts || {};
const homeText = (key, original) => esc(homeTexts[key] || original);
function homeBody() {
  const selected = products.slice(0, 4);
  const nameWords = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean);
  const photoOwner = (name) => { const words = nameWords(name.replace(/^[0-9a-f]{8}_/, '')); const score = (item) => nameWords(item.name).filter((w) => words.includes(w)).length; return products.filter((item) => (item.images || []).some((img) => img.replace(/\.[^.]+$/, '') === name)).sort((x, y) => score(y) - score(x))[0]; };
  const gallery = featuredImages.map((name) => ({ name, product: photoOwner(name) })).filter((item) => item.product).map(({ name, product }) => `<a href="${productPath(product, products.indexOf(product))}"><figure><img src="${imageUrl(name)}" alt="${esc(product.name)}" loading="lazy"><figcaption>${esc(product.name)} · ${esc(price(product))}</figcaption></figure></a>`).join('');
  const welcomeFacts = [['Nature of Business', 'Manufacturer'], ['Total Number of Employees', '11 to 25 People'], ['GST Registration Date', '28-01-2019'], ['Legal Status of Firm', 'Limited Company'], ['Annual Turnover', '40 L - 1.5 Cr'], ['Import Export Code (IEC)', 'AACCO7364A'], ['GST No.', '33AACCO7364A1ZS'], ['CIN No.', 'U29100TN2018PTC123374']];
  const welcome = `<section class="section wrap welcome-panel"><div><h2>Welcome to Oprl Biosciences Pvt. Ltd.</h2><p>Since our inception in the year <b>2012</b>, we <b>"Orange</b>", have made our identity as a finest most manufacturer, supplier and retailer of Industrial Equipment. The offered range is made from the finest raw components and includes <b>Horizontal and vertical Electrophoresis System</b>, <b>Electrophoresis Power Supply</b> (programmable &amp; Digital), <b>Blotting Apparatus, Teaching kits</b> like <b>Molecular biology Teaching kits, Immunology teaching kits, Extraction kits, Labware</b>. There is great demand for our products in the market sphere because of their precise quality standards. We work in abidance to the set industry norms &amp; guidelines which helps us to maintain supreme level of quality in our provided facilities. These products are widely acclaimed for the commendable functionality and superior service life.</p><p>For the attainment of our organization goals &amp; objectives, we provide the best facilities to our customers. We have an advanced state-of-the-art infrastructural facility that is parted into several small units. Additionally, we work to provide full customer satisfaction for that we have enabled better management operations in our business facility. Also, with the help of experts we manage this facility in a supreme most manner. In addition to this, we regularly upgraded the entire infrastructure facility as per the latest industry norms.</p><a href="/about">more...</a></div><dl>${welcomeFacts.map(([key, value]) => `<div><dt>${esc(key)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl><p>IndiaMART TrustSeal Verified · Payment Protected</p></section>`;
  return `<main><section class="hero"><div class="wrap hero-inner"><div class="hero-copy"><div class="eyebrow"><span></span>${homeText('hero.eyebrow', 'CHENNAI · INDIA · EST. 2012')}</div><h1>Tools for the work behind every discovery.</h1><p>Biotech kits, ELISA kits, reagents and laboratory equipment for research and institutional teams.</p><form action="/products" class="hero-search"><input name="q" aria-label="Search catalogue" placeholder="Search products, categories or catalogue numbers"><button>Search catalogue</button></form></div><div class="hero-image">${selected[0]?.mainImage ? `<img src="${imageUrl(selected[0].mainImage)}" alt="${esc(selected[0].name)}">` : ''}</div></div></section><section class="section wrap"><div class="section-head"><div class="eyebrow"><span></span>SELECTED FROM THE ARCHIVE</div><h2>Products and workspaces</h2></div><div class="showcase-grid">${gallery}</div></section>${welcome}<section class="facts wrap"><div class="fact"><span>01</span><b>${homeText('facts.1', 'Established 2012')}</b></div><div class="fact"><span>02</span><b>${homeText('facts.2', '46 product categories')}</b></div><div class="fact"><span>03</span><b>${homeText('facts.3', 'Made in India')}</b></div><div class="fact"><span>04</span><b>${homeText('facts.4', 'Export up to 20%')}</b></div></section><section class="section wrap"><div class="section-head"><div class="eyebrow"><span></span>FIND YOUR FIELD</div><h2>Browse all 46 categories</h2></div>${categoryLinks()}</section><section class="section section-soft"><div class="wrap"><div class="section-head"><div class="eyebrow"><span></span>SELECTED PRODUCTS</div><h2>Featured products</h2></div><div class="product-grid">${selected.map((product) => productCard(product, products.indexOf(product))).join('')}</div></div></section><section class="section wrap"><h2>Search. Compare. Connect. Quote.</h2><p>Browse supplied specifications, share your application and request pricing from Oprl Biosciences.</p><a href="/contact#enquiry">Request a quote</a></section><section class="section wrap"><h2>Ratings from our IndiaMART listing</h2><p>4.9 out of 5 from 40 users.</p><a href="/reviews">Read all reviews</a></section></main>`;
}

const companyProfile = [
  ['Nature of business', 'Manufacturer'], ['Additional business', 'Factory / Manufacturing'], ['Company CEO', 'Nagajothi Jothi'],
  ['Registered address', 'Plot No. 3, Door No 3/5, 3rd Cross Street, Vigneshwara Nagar, Ullagaram, Madipakkam, Chennai – 600091, Tamil Nadu, India'],
  ['Employees', '11 to 25 People'], ['GST registration date', '28-01-2019'], ['Legal status', 'Limited Company'],
  ['Annual turnover', '40 L – 1.5 Cr'], ['GST partners', 'Narayanasamy Raguraman, Saravanakumar'], ['Export percentage', 'Up to 20%'],
  ['Location type', 'Urban'], ['Building infrastructure', 'Permanent'], ['Size of premises', '3,000 square feet'], ['Space around', 'Front porch'],
  ['Import Export Code', 'AACCO7364A'], ['Banker', 'ICICI Bank, Canara Bank'], ['GST No.', '33AACCO7364A1ZS'], ['CIN No.', 'U29100TN2018PTC123374'],
  ['Payment mode', 'RTGS, Wire Transfer, Online, DD, Cheque, Credit Card, Cash, Bank Transfer, Pay Order'], ['Shipment mode', 'By Road, By Air'],
];
function aboutBody() {
  return `${intro('ABOUT OPRL', 'Products for laboratory work, from Chennai.', 'Oprl Biosciences Pvt. Ltd. trades as Orange and supplies biotech kits, teaching kits, reagents and laboratory equipment.')}<section class="wrap about-lead"><h2>Introduction &amp; Profiles</h2><p>We, "<b>Orange</b>", established in the year <b>2012</b> is company that manufacturering, supplying and retailing of Industrial Equipment. Our offered products are Electrophoresis System, Electrophoresis Programmable Power Supply and Plastic Labware. They have undergone rigorous testing to ensure flawless functionality. The entire assortment of the aforementioned are rigged with high values of performance and reliability.</p><p>To ensure customer satisfaction, we have set strict and stringent parameters to allow only the best products into the market that our company has to offer. Our experts heavily scrutinize the input of raw ingredients and the final inspection of finished products. We rely on a vastly spreading infrastructural facility to undertake the production processes of the company. Our competent workforce is trusted with the handling and monitoring of all the ongoing tasks and organizational workings. We stand tall with receiving contracts in bulk and dispersing supplies with perfect sense of time.</p><p>The company is owned under sole proprietorship of "<b>Mr. Vijay</b>". Our products has prospered to surreal heights under his competence and cute sense of dealing with the clients. He represents the public face of the company. We hope for a bright future for the company under his guidance.</p><p>IndiaMART Trust Seal Verified</p><figure><img src="/images/facility-building.webp" alt="Our Office Outside Image" loading="lazy"><figcaption>Infrastructure Facilities · Our Office Outside Image</figcaption></figure></section><section class="section section-soft"><div class="wrap"><h2>Company profile</h2><div class="profile-grid">${companyProfile.map(([key, value]) => `<div><span>${esc(key)}</span><b>${esc(value)}</b></div>`).join('')}</div><h3>Certificate of Registration</h3><figure><img class="certificate-image" src="/images/gst-registration.webp" alt="Our GST Certificate" loading="lazy"><figcaption>Our GST Certificate</figcaption></figure></div></section><section class="section wrap"><h2>Our Team</h2><p>We proudly say that we have a team of enthusiastic employees that renders best quality products within the given time frame. All our efforts are directed towards the attainment of the firm’s goals and objectives. All professional working with us are recruited only after checking their skills and ability to handle the particular domain. Fort the smooth &amp; swift accomplishment of given tasks, we have sorted this unit into a number of highly operational units. This unit helps us to boost the production standards of our firm.</p><p><b>Our some points</b>:</p><ul><li>Engineers</li><li>Technicians</li><li>Laborers</li><li>Marketing staff</li><li>Sales staff</li><li>Production unit</li></ul><h3>Quality Assurance</h3><p>With immense experience of domain we are providing our clients with the best facilities of critical industrial &amp; lab equipments. Enabled with the best features these products are available with us in variety of assortments. Also, we are using finest raw materials and modern machinery in our production process. Owing to best features &amp; specs the offered products are high in functionality &amp; precision.</p><p><b>There are some points</b>:</p><ul><li>Durability</li><li>Efficiency</li><li>Reliability</li><li>Resistance</li><li>Performance</li></ul><h3>Why Us?</h3><p>We work in order to meet the variegated needs of our clients and have gained the status of a leading manufacturers and suppliers of industrial &amp; lab equipment domain. Also, we maintain high quality standards in our entire range and engaged in serving our clients in the best possible manner by following all the set industry norms and guidelines. Owing to this the product’s quality is highly standardized, has a longer functional life and a superior functionality.</p><p><b>Our factors</b>:</p><ul><li>Real-time experience</li><li>Talented employees</li><li>Potential to meet bulk orders</li><li>Wide distribution network</li><li>Transparent business polices</li><li>Competitive prices</li></ul><h3>Infrastructure &amp; Team</h3><p>Having made sound business relations with some famed names of the industry, we ensure our client's demands are always met with perfection. We are supported by a team of highly experienced sourcing agents who find out the most liked vendor of the required products for us. These names are famous in the industry for manufacturing their product range, which includes Electrophoresis System, Electrophoresis Programmable Power Supply, Gel Electrophoresis Unit, Blotting System etc, as per the international quality standards and at reasonable price and also they deliver our products on time thus it helps us to fulfill our client's demands.</p><h3>Manufacturing Process</h3><p>Manufacturer of laboratory Instruments sucha as <b>Electrophoresis unit</b> ,<b>Electrophoresis Power supply</b>,<b>UV transilluminator</b> ,Blotting Apparatus, <b>Molecular biology Teaching kits</b>, <b>Immunology Teaching kits</b>, Microbiology teaching kits,<b>Buffers</b> and <b>Reagents, Enzymes</b>, DNA and Markers (DNA &amp; Protein) etc..</p><h3>Terms &amp; Conditions</h3><p>Disclaimer: No drug is sold without a valid prescription</p><figure><img src="/images/facility-stock.webp" alt="Our Stock" loading="lazy"><figcaption>Our Warehouse · Our Stock</figcaption></figure><figure><img src="/images/facility-office.webp" alt="Our Office" loading="lazy"><figcaption>Infrastructural Set-Up · Our Office</figcaption></figure></section>`;
}
function catalogueBody() {
  return `${intro('PRODUCT DIRECTORY', 'Explore the catalogue', 'Search 554 product entries across 46 categories by product name, category, catalogue number or brand.')}<section class="wrap all-categories"><h2>All categories</h2>${categoryLinks()}</section><section class="section wrap"><h2>All 554 products</h2><div class="product-grid">${products.map(productCard).join('')}</div></section>`;
}
function categoryBody(category) {
  return `${intro('CATEGORY', category.name, category.description)}<section class="wrap all-categories"><p>${category.items.length} products</p><div class="product-grid">${category.items.map((product) => productCard(product, products.indexOf(product))).join('')}</div></section>`;
}
const stockLd = { in_stock: 'InStock', out_of_stock: 'OutOfStock', made_to_order: 'MadeToOrder', discontinued: 'Discontinued' };
function productBody(product, index) {
  const pictures = sourceImages(product);
  const doubtfulFields = (product.specs || []).map(([key, value]) => `<div class="spec-row"><b>${esc(key)}</b><span>${esc(value)}</span></div>`).join('');
  const description = (product.description || []).map((text) => `<p>${esc(text)}</p>`).join('');
  const extra = (product.extraTables || []).map((table) => `<section><h3>${esc(table[0]?.join(' · ') || 'Additional product table')}</h3><div class="spec-table">${table.slice(1).map((row) => `<div class="spec-row"><b>${esc(row[0])}</b><span>${esc(row.slice(1).join(' · '))}</span></div>`).join('')}</div></section>`).join('');
  const additional = (product.additional || []).map((text) => `<p>${esc(text)}</p>`).join('');
  return `<main><div class="wrap breadcrumbs"><a href="/">Home</a> / <a href="${categoryPath(product.category)}">${esc(product.category)}</a> / ${esc(product.name)}</div><section class="wrap detail-layout"><div class="detail-gallery"><div class="detail-main-image">${pictures[0] ? `<img src="${imageUrl(pictures[0])}" alt="${esc(product.name)}">` : '<div class="product-placeholder">Image available on request</div>'}</div>${pictures.length > 1 ? `<div class="thumb-row">${pictures.map((picture, imageIndex) => `<img src="${imageUrl(picture)}" alt="${esc(product.name)} image ${imageIndex + 1}" loading="lazy">`).join('')}</div>` : ''}</div><div class="detail-info"><div class="eyebrow"><span></span>${esc(product.category)}</div><h1>${esc(product.name)}</h1>${brand(product) || sku(product) ? `<div class="detail-brand">${esc([brand(product), sku(product)].filter(Boolean).join(' · '))}</div>` : ''}<div class="detail-price">${esc(price(product))}</div><p>Product information is shown as supplied. Confirm availability and request a quotation.</p><div class="detail-actions"><a class="button" href="/contact?product=${encodeURIComponent(product.name)}#enquiry">Get best quote</a>${settings.phone ? `<a href="${telHref}">Call ${esc(settings.phone)}</a>` : ''}</div>${product.brochure && !/(indiamart|imimg)\.com/i.test(product.brochure) ? `<p><a class="text-link" href="${esc(product.brochure)}" target="_blank" rel="noreferrer">View brochure</a></p>` : ''}</div></section><section class="wrap detail-content"><div class="detail-main"><h2>Specifications</h2><div class="spec-table">${doubtfulFields}</div>${description ? `<section><h2>About this product</h2>${description}</section>` : ''}${extra}${additional ? `<section><h2>Additional information</h2>${additional}</section>` : ''}${product.youtube?.length ? `<section><h2>Product videos</h2>${product.youtube.map((id) => `<p><a href="https://www.youtube.com/watch?v=${esc(id)}" target="_blank" rel="noreferrer">Watch product video</a></p>`).join('')}</section>` : ''}</div></section></main>`;
}
/** Product details for search engines. Only facts we have: no availability unless staff set it. */
function productLd(product, index) {
  const pictures = sourceImages(product).map((name) => `${origin}${imageUrl(name)}`);
  const offerPrice = product.price?.replace(/,/g, '').trim();
  const url = `${origin}${productPath(product, index)}`;
  return {
    '@context': 'https://schema.org', '@type': 'Product', name: product.name, url,
    description: product.description?.join(' ').slice(0, 500) || `${product.name} from Oprl Biosciences.`,
    ...(pictures.length ? { image: pictures } : {}),
    ...(sku(product) ? { sku: sku(product) } : {}),
    ...(brand(product) ? { brand: { '@type': 'Brand', name: brand(product) } } : {}),
    category: product.category,
    ...(offerPrice ? { offers: { '@type': 'Offer', url, priceCurrency: 'INR', price: offerPrice, ...(stockLd[product.availability] ? { availability: `https://schema.org/${stockLd[product.availability]}` } : {}), seller: { '@type': 'Organization', name: 'Oprl Biosciences Pvt. Ltd.' } } } : {}),
  };
}
function reviewsBody() {
  const reviewHtml = reviews.map(([name, location, date, stars, product, comment, tags], index) => `<article class="review-row"><span>${String(index + 1).padStart(2, '0')}</span><div><b>${esc(name)}</b><p>${esc(location)} · ${esc(product || '')}${comment ? ` · ${esc(comment)}` : ''}</p>${tags ? `<p>${esc(tags.split('/').join(' · '))}</p>` : ''}</div><span>${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}</span><time>${esc(date)}</time></article>`).join('');
  return `${intro('CUSTOMER FEEDBACK', 'Ratings from our IndiaMART listing', '4.9 out of 5 from 40 users.')}<section class="wrap rating-overview"><h2>4.9 / 5 · 40 users</h2><p>5 stars 70% · 4 stars 15% · 3 stars 13% · 2 stars 0% · 1 star 2%</p><p>User Satisfaction: Response 90%, Quality 100%, Delivery 100%</p></section><section class="wrap review-list">${reviewHtml}</section>`;
}
function genericBody(page) {
  switch (page.kind) {
    case 'home': return homeBody();
    case 'about': return aboutBody();
    case 'catalogue': return catalogueBody();
    case 'category': return categoryBody(page.category);
    case 'product': return productBody(page.product, page.index);
    case 'reviews': return reviewsBody();
    case 'photos': return `${intro('PHOTOS', 'Photos', '')}<section class="wrap photo-gallery">${photoTiles.map(([index, img, priceText]) => { const product = products[index]; return product ? `<article class="photo-card"><a href="${productPath(product, index)}"><img src="${imageUrl(img)}" alt="${esc(product.name)}" loading="lazy"></a><a href="${productPath(product, index)}">${esc(product.name)}</a><span>${esc(priceText)}</span><a class="button" href="/contact?product=${encodeURIComponent(product.name)}#enquiry">Get Best Quote</a></article>` : ''; }).join('')}</section>`;
    case 'careers': return `${intro('CAREERS', 'Work with Oprl Biosciences.', 'Current openings at Oprl Biosciences Pvt. Ltd.')}<section class="wrap career-layout"><article>${jobs.map((job) => `<h2>${esc(job.title)}</h2>${job.onHold ? '<p>On hold: not taking applications right now.</p>' : ''}${job.location ? `<p>${esc(job.location)}</p>` : ''}<ol>${(job.points || []).map((point) => `<li>${esc(point)}</li>`).join('')}</ol>${job.requirements?.length ? `<h3>Requirements</h3><ul>${job.requirements.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}`).join('')}</article><article><h2>Job Application Form</h2><p>Only jpg,jpeg,bmp,gif,png,txt,doc,docx,pdf,xls,odt,xlsx formats are allowed</p>${quoteForm(true)}</article></section>`;
    case 'contact': return `${intro('CONTACT', 'Tell us what you are looking for.', 'Contact Oprl Biosciences for product information and quotation requests.')}<section class="wrap contact-layout"><div class="contact-info"><h2>Oprl Biosciences Pvt. Ltd.</h2><p>Nagajothi · Manager</p><p>${esc(settings.address.join(' '))}</p><p>${phoneLink}</p>${settings.email ? `<p><a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a></p>` : ''}<p>90% Response Rate</p><p>12.9703, 80.18997 · <a href="https://www.google.com/maps?q=12.9703,80.18997">View map and directions</a></p><h3>Other Contact Details</h3><p><b>Branch Office</b> · Vijay · 29A, Drowpathy Amman Koil Street, Madipakkam, India</p><p><b>Branch Office</b> · Vijay · 25, Mas Castle, Drowpathy amman Koil street, Ullagaram, Chennai, India</p></div><div><h2>Contact Us</h2><p><b>To Get Best QUOTES Describe Your Requirements in Detail Like:</b></p><ul><li>What Are You Looking For</li><li>Features / Specifications</li><li>Application / Usage</li><li>Minimum Order Quantity, etc</li></ul>${quoteForm()}</div></section>`;
    case 'track': return `${intro('YOUR REQUESTS', 'Track your request', 'Enter your email address and we will send you a code. No reference or password needed.')}`;
    case 'site-map': return `${intro('SITE MAP', 'Explore Oprl Biosciences', 'Browse company information, product categories and contact options.')}<section class="wrap sitemap"><a href="/">Home</a><a href="/about">About</a><a href="/products">All products (${products.length})</a>${categories.map((category) => `<a href="${categoryPath(category.name)}">${esc(category.name)} (${category.items.length})</a>`).join('')}<a href="/photos">Photos</a><a href="/reviews">Reviews</a><a href="/careers">Careers</a><a href="/contact">Contact</a><a href="/terms">Terms &amp; Privacy policy</a></section>`;
    case 'not-found': return `<main class="not-found wrap"><div class="eyebrow"><span></span>404</div><h1>We couldn't find that page.</h1><a class="button" href="/products">Browse products</a></main>`;
    case 'terms': return `${intro('COMPANY INFORMATION', 'Terms of use & Privacy policy', page.description)}<section class="wrap legal-copy"><h2>Product information</h2><p>Product information is supplied from the company catalogue. Confirm availability, price and specifications with Oprl Biosciences before ordering.</p><p>Research Use Only items are identified where marked in the source data.</p><p>Disclaimer: No drug is sold without a valid prescription.</p></section>`;
    default: return `${intro('OPRL BIOSCIENCES', page.title, page.description)}`;
  }
}

// No rating here: Google does not accept a business's own rating, or one taken from another site.
const localBusiness = {
  '@context': 'https://schema.org', '@type': 'LocalBusiness', name: 'Oprl Biosciences Pvt. Ltd.', alternateName: 'Orange', url: origin, telephone: settings.phoneIntl || settings.phone,
  address: { '@type': 'PostalAddress', streetAddress: '2nd, 3/5, 3rd Cross Street, Vigneshwara Nagar, Ullagaram, Madipakkam', addressLocality: 'Chennai', postalCode: '600091', addressRegion: 'Tamil Nadu', addressCountry: 'IN' },
  geo: { '@type': 'GeoCoordinates', latitude: 12.9703, longitude: 80.18997 },
};
const base = fs.readFileSync(path.join(out, 'index.html'), 'utf8');

// Data files a page needs (server/products/siteData.ts), fetched together with its scripts.
const SITE_WIDE_DATA = ['settings', 'home-catalogue', 'hero-slides', 'home-featured', 'home-images', 'home-content', 'reviews', 'jobs'];
const CATALOGUE_DATA = ['products', 'card-images', 'legacy-redirects'];
const CATALOGUE_KINDS = ['catalogue', 'category', 'product', 'site-map', 'photos', 'not-found'];
const preloads = (kind) => [...SITE_WIDE_DATA, ...(CATALOGUE_KINDS.includes(kind) ? CATALOGUE_DATA : []), ...(kind === 'photos' ? ['photos'] : [])]
  .map((name) => `<link rel="modulepreload" href="/site-data/${name}.js"/>`).join('');

function writePage(route) {
  const canonical = `${origin}${route.path}`;
  const heroImage = route.product && cardImage(route.product) ? `${origin}${imageUrl(cardImage(route.product))}` : `${origin}/images/facility-building.webp`;
  const htmlTitle = route.title;
  const jsonLd = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
  // In the head, because React replaces the body. lib/meta.ts removes it when the visitor moves on.
  const productData = route.product ? `<script type="application/ld+json" data-page="${esc(route.path)}">${jsonLd(productLd(route.product, route.index))}</script>` : '';
  const address = route.kind === 'not-found' ? '<meta name="robots" content="noindex"/>' : `<link rel="canonical" href="${esc(canonical)}"/>`;
  const openGraphType = route.product ? 'product' : 'website';
  let html = base
    .replace(/<title>.*?<\/title>/s, `<title>${esc(htmlTitle)}</title>`)
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(route.description)}" />`)
    .replace('<body>', route.kind === 'about' ? '<body class="on-about">' : '<body>')
    .replace('<div id="root"></div>', () => `<div id="root">${genericBody(route)}</div>`)
    .replace('</head>', () => `${preloads(route.kind)}${address}<meta property="og:type" content="${openGraphType}"/><meta property="og:title" content="${esc(htmlTitle)}"/><meta property="og:description" content="${esc(route.description)}"/><meta property="og:url" content="${esc(canonical)}"/><meta property="og:site_name" content="Oprl Biosciences"/><meta property="og:image" content="${esc(heroImage)}"/><meta name="twitter:card" content="summary_large_image"/><meta name="twitter:title" content="${esc(htmlTitle)}"/><meta name="twitter:description" content="${esc(route.description)}"/><meta name="twitter:image" content="${esc(heroImage)}"/><script type="application/ld+json">${jsonLd(localBusiness)}</script>${productData}</head>`);
  const destination = route.kind === 'not-found' ? path.join(out, '404.html') : path.join(out, route.path.replace(/^\//, ''), 'index.html');
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, html);
}

routeRecords.forEach(writePage);
// Sent with a 404 status for addresses that do not exist (server/_core/staticSite.ts; Netlify does the same).
writePage({ path: '/404', title: 'Page not found | Oprl Biosciences', description: 'The requested Oprl Biosciences page could not be found.', kind: 'not-found' });

// Old product URLs → current slugs, and the old site's .html pages. _redirects
// gives real 301s from our own server (server/_core/staticSite.ts) and on
// Netlify ("!" = even where a stub page exists);
// the stub pages cover hosts without redirect support (and no-JS crawlers).
const redirectEntries = Object.entries({ ...legacyRedirects, '/privacy-policy': '/terms' });
if (redirectEntries.length) {
  fs.writeFileSync(path.join(out, '_redirects'), [...redirectEntries, ...Object.entries(oldPageRedirects(categories))].map(([from, to]) => `${from} ${to} 301!`).join('\n') + '\n');
  for (const [from, to] of redirectEntries) {
    const destination = path.join(out, from.replace(/^\//, ''), 'index.html');
    if (fs.existsSync(destination)) continue; // a real page already owns this path
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Redirecting…</title><meta http-equiv="refresh" content="0; url=${to}"><link rel="canonical" href="${origin}${to}"><script>location.replace(${JSON.stringify(to)})</script></head><body><p>Redirecting to <a href="${to}">${to}</a></p></body></html>`);
  }
}
const sitemapRoutes = routeRecords.filter((route) => route.path !== '/admin');
const sitemap = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemapRoutes.map((route) => `<url><loc>${esc(origin + route.path)}</loc></url>`).join('')}</urlset>`;
const robots = `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/*\nSitemap: ${origin}/sitemap.xml\n`;
for (const target of [out, path.join(root, 'client/public')]) {
  fs.writeFileSync(path.join(target, 'sitemap.xml'), sitemap);
  fs.writeFileSync(path.join(target, 'robots.txt'), robots);
}
fs.writeFileSync(path.join(out, 'manus-routes.json'), JSON.stringify({ routes: pages.map(({ path: routePath, title }) => ({ path: routePath, title })).concat([{ path: '/category/:slug', title: 'Product category' }, { path: '/products/:slug', title: 'Product detail' }]) }));
const missing = routeRecords.filter((route) => route.product?.mainImage && !fs.existsSync(path.join(root, 'client/public', imageUrl(route.product.mainImage).replace(/^\//, ''))));
const missingFeatured = featuredImages.filter((name) => !fs.existsSync(path.join(root, 'client/public', imageUrl(name).replace(/^\//, ''))));
if (missingFeatured.length) throw new Error(`Missing showcase images: ${missingFeatured.join(', ')}`);
if (missing.length) throw new Error(`${missing.length} product images are missing from static assets.`);
console.log(`Pre-rendered ${routeRecords.length} content-bearing pages (${products.length} products, ${categories.length} categories); sitemap contains ${sitemapRoutes.length} public URLs.`);
