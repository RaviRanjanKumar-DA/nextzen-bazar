import { useState } from 'react';
import { AddressForm, AddressText } from '@/address';
import type { AddressView } from '@nextzen/shared';
import { NeedLogin, Notice, Row, Waiting } from '@/bits';
import { useI18n } from '@/i18n';
import { useAction, useLoad } from '@/load';
import { useSession } from '@/session';
import { Button, Card, Screen } from '@/ui';

export default function Addresses() {
  return (
    <NeedLogin>
      <List />
    </NeedLogin>
  );
}

function List() {
  const { t } = useI18n();
  const { api } = useSession();
  const list = useLoad('addresses', (a) => a.get<AddressView[]>('/addresses'));
  const { busy, error, run } = useAction();
  const [open, setOpen] = useState<string | null>(null); // address id, or "new"
  const done = () => {
    setOpen(null);
    void list.reload();
  };
  return (
    <Screen pull={list.pull}>
      <Notice kind="error">{error}</Notice>
      {!list.data && <Waiting error={list.error} retry={list.reload} />}
      {list.data?.map((a) => (
        <Card key={a.id}>
          {open === a.id ? (
            <AddressForm address={a} onSaved={done} onCancel={() => setOpen(null)} />
          ) : (
            <>
              <AddressText a={a} />
              <Row>
                <Button
                  small
                  variant="outline"
                  title={t('address.edit')}
                  onPress={() => setOpen(a.id)}
                />
                <Button
                  small
                  variant="link"
                  title={t('admin.delete')}
                  disabled={busy}
                  onPress={() =>
                    void run(() => api.delete(`/addresses/${a.id}`)).then((ok) => ok && done())
                  }
                />
              </Row>
            </>
          )}
        </Card>
      ))}
      {open === 'new' ? (
        <Card>
          <AddressForm onSaved={done} onCancel={() => setOpen(null)} />
        </Card>
      ) : (
        <Button variant="outline" title={t('address.add')} onPress={() => setOpen('new')} />
      )}
    </Screen>
  );
}
