import '../../src/style.css';
import '../../src/checkout.css';
import '../../src/gallery.css';
import { Shell, viewportOf } from '../../lib/shell';

// markup: markup/gallery.html
export const viewport = viewportOf('gallery');

export default function Layout({ children }) {
  return <Shell name="gallery">{children}</Shell>;
}
