import { router } from "./index";
import { inquiriesRouter } from "./routers/inquiries";
import { newsletterRouter } from "./routers/newsletter";
import { auctionsRouter } from "./routers/auctions";
import { bidsRouter } from "./routers/bids";
import { productsRouter } from "./routers/products";
import { ordersRouter } from "./routers/orders";
import { artworksRouter } from "./routers/artworks";
import { shippingMethodsRouter } from "./routers/shippingMethods";
import { bannersRouter } from "./routers/banners";
import { artworkImagesRouter } from "./routers/artworkImages";
import { waitlistRouter } from "./routers/waitlist";
import { contactsRouter } from "./routers/contacts";
import { certificatesRouter } from "./routers/certificates";
import { collectionsRouter } from "./routers/collections";
import { galleryRouter } from "./routers/gallery";
import { critiqueRouter } from "./routers/critique";
import { paintsRouter } from "./routers/paints";
import { categoriesRouter } from "./routers/categories";
import { menuRouter } from "./routers/menu";

// No checkout router: sales go by invoice and bank transfer, since card payments need a fiscal device (Н-18, #63).
export const appRouter = router({
  inquiries: inquiriesRouter,
  newsletter: newsletterRouter,
  auctions: auctionsRouter,
  bids: bidsRouter,
  products: productsRouter,
  orders: ordersRouter,
  artworks: artworksRouter,
  collections: collectionsRouter,
  gallery: galleryRouter,
  shippingMethods: shippingMethodsRouter,
  banners: bannersRouter,
  artworkImages: artworkImagesRouter,
  waitlist: waitlistRouter,
  contacts: contactsRouter,
  certificates: certificatesRouter,
  critique: critiqueRouter,
  paints: paintsRouter,
  categories: categoriesRouter,
  menu: menuRouter,
});

export type AppRouter = typeof appRouter;
export const createCaller = appRouter.createCaller;
