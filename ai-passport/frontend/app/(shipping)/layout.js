import '../../src/style.css';
import '../../src/checkout.css';
import '../../src/legal.css';
import { Shell, viewportOf } from '../../lib/shell';

// markup: markup/shipping.html
export const viewport = viewportOf('shipping');

export default function Layout({ children }) {
  return <Shell name="shipping">{children}</Shell>;
}
