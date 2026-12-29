import '../../src/style.css';
import '../../src/checkout.css';
import '../../src/legal.css';
import { Shell, viewportOf } from '../../lib/shell';

// markup: markup/refund.html
export const viewport = viewportOf('refund');

export default function Layout({ children }) {
  return <Shell name="refund">{children}</Shell>;
}
