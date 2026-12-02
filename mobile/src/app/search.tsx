import Loader from "../components/Loader";
import React, { useState, useEffect } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Screen, Card, Field, Label, Button, Choices, ErrorMessage, s } from '../components/ui';
import { useResource, money } from '../lib/state';
export default function Search() {
  const [text, setText] = useState(''), [query, setQuery] = useState(''), [type, setType] = useState('all'), [sort, setSort] = useState('date_desc'), [from, setFrom] = useState(''), [to, setTo] = useState(''), [page, setPage] = useState(1);
  useEffect(() => { const timer = setTimeout(() => setQuery(text), 350); return () => clearTimeout(timer); }, [text]);
  const params = new URLSearchParams({ q: query, sort, page: String(page), limit: '20' });
  if (type !== 'all') params.set('type', type);
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) params.set('from', from);
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) params.set('to', to);
  const { data, error, loading } = useResource(`/search?${params}`);
  const change = (setter: (v: string) => void) => (value: string) => { setter(value); setPage(1); };
  return <Screen title="Find an entry"><Button secondary title="Back" onPress={() => router.back()} /><Field label="Title, person or date" value={text} onChangeText={change(setText)} /><Choices values={['all', 'income', 'expense', 'borrow', 'lend']} value={type} onChange={change(setType)} /><Field label="From date (YYYY-MM-DD, optional)" value={from} onChangeText={change(setFrom)} /><Field label="To date (YYYY-MM-DD, optional)" value={to} onChangeText={change(setTo)} /><Choices values={['date_desc', 'date_asc', 'amount_desc', 'amount_asc']} value={sort} onChange={change(setSort)} /><ErrorMessage message={error} />{loading && !data && <Loader variant="grid" label="Searching" />}{data?.results?.map((r: any) => <Card key={`${r._type}:${r._id}`}><Label>{r.title || r.personName} · {money(r.amount)}</Label><Label muted>{r._type} · {r.date?.slice(0, 10)}</Label><Button secondary title="Open entry" onPress={() => router.push({ pathname: '/record', params: { kind: r._type, id: r._id } })} /></Card>)}{data?.results?.length === 0 && <Label muted>No matching entries.</Label>}<View style={s.row}><Button secondary title="Previous" disabled={page <= 1} onPress={() => setPage(page - 1)} /><Label>{page} / {Math.max(1, data?.pagination?.totalPages || 1)}</Label><Button secondary title="Next" disabled={page >= (data?.pagination?.totalPages || 1)} onPress={() => setPage(page + 1)} /></View></Screen>;
}
