import '../../src/style.css';
import '../../src/checkout.css';
import { Shell, viewportOf } from '../../lib/shell';

// markup: markup/checkout.html
export const viewport = viewportOf('checkout');

export default function Layout({ children }) {
  return <Shell name="checkout">{children}</Shell>;
}
