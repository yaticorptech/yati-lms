import '../../src/style.css';
import '../../src/checkout.css';
import '../../src/legal.css';
import { Shell, viewportOf } from '../../lib/shell';

// markup: markup/contact.html
export const viewport = viewportOf('contact');

export default function Layout({ children }) {
  return <Shell name="contact">{children}</Shell>;
}
