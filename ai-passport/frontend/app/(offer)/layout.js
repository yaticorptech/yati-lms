import { Shell, viewportOf } from '../../lib/shell';

// markup: markup/offer.html — the old offer page; it only sends the visitor on to /checkout
export const viewport = viewportOf('offer');

export default function Layout({ children }) {
  return <Shell name="offer">{children}</Shell>;
}
