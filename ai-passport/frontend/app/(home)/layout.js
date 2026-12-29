import '../../src/style.css';
import '../../src/gallery.css'; // the gallery globe above the pricing card
import '../../src/evolve.css'; // the X3 Card → X3 Kit story (third section)
import '../../src/parents.css'; // the "For parents" section after "Who it's for"
import { Shell, viewportOf } from '../../lib/shell';

// markup: markup/index.html
export const viewport = viewportOf('index');

export default function Layout({ children }) {
  return <Shell name="index">{children}</Shell>;
}
