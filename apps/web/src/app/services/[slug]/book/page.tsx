import { privateMetadata } from '@/lib/private-page';
import { BookView } from './book-view';

export const generateMetadata = privateMetadata('book.title', '/services');

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <BookView slug={(await params).slug} />;
}
