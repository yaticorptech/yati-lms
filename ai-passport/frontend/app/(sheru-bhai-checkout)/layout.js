import '../../src/style.css';
import '../../src/checkout-sheru.css'; // checkout.css in the Sheru Bhai colours (scripts/sheru-theme.mjs)
import '../../src/sheru.css';
import { Shell, viewportOf } from '../../lib/shell';

// markup: markup/checkout.html in the Sheru Bhai Club theme (lib/variants.js adds body.sb; checkout.js reads it)
export const viewport = viewportOf('sheru-bhai-checkout');

export default function Layout({ children }) {
  return <Shell name="sheru-bhai-checkout">{children}</Shell>;
}
