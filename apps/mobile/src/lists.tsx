import type { ReactElement, ReactNode } from 'react';
import { ActivityIndicator, FlatList, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Waiting } from './bits';
import { useTheme } from './theme';
import type { usePages } from './load';

/** A long list that loads more by itself. */
export function PagedList<I extends { id: string }>({
  pages,
  render,
  empty,
  header,
  footer,
  columns = 1,
}: {
  pages: Pick<
    ReturnType<typeof usePages<I, { items: I[]; total: number }>>,
    'items' | 'last' | 'error' | 'more' | 'reload' | 'pull'
  >;
  render: (item: I) => ReactElement;
  empty: ReactNode;
  header?: ReactElement;
  footer?: ReactElement; // after the last item
  columns?: number;
}) {
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { items, last, error } = pages;
  return (
    <FlatList
      key={columns}
      data={items ?? []}
      keyExtractor={(i) => i.id}
      renderItem={({ item }) => render(item)}
      numColumns={columns}
      {...(columns > 1 ? { columnWrapperStyle: { gap: 12 } } : {})}
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 24 + bottom, gap: 12 }}
      keyboardShouldPersistTaps="handled"
      onEndReached={pages.more}
      onEndReachedThreshold={0.6}
      refreshControl={
        <RefreshControl refreshing={pages.pull.refreshing} onRefresh={pages.pull.refresh} />
      }
      ListHeaderComponent={header}
      ListEmptyComponent={
        items && !error ? <>{empty}</> : <Waiting error={error} retry={pages.reload} />
      }
      ListFooterComponent={
        items && last && items.length && items.length < last.total ? (
          <ActivityIndicator color={c.primary} style={{ margin: 16 }} />
        ) : (
          footer
        )
      }
    />
  );
}
