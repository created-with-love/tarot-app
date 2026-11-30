import { OracleRoute } from '../../OracleRoute';

export default async function ReadingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OracleRoute readingId={id} />;
}
