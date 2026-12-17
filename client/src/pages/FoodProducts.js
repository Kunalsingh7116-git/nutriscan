import { LoadSlot } from '../components/RouteLoading';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { getAll } from '../utils/paginatedApi';
import { FoodSticker, PillRow, SkyHeader, Tech, useToday } from '../components/TabKit';
import { libraryFoods, filterFoods } from '../utils/libraryFoods';
import SavedFoods from '../components/SavedFoods';
import { PackageOpen, Plus, Search, X, BookOpen } from 'lucide-react';
import SmoothButton from '../components/ui/SmoothButton';
import { dateKey, timeKey } from '../utils/mealDate';

const customFoodNutrients = [
  ['calories', 'Calories (kcal)'], ['protein', 'Protein (g)'], ['carbs', 'Carbohydrates (g)'],
  ['fat', 'Fat (g)'], ['fiber', 'Fiber (g)'], ['sugar', 'Sugar (g)'], ['sodium', 'Sodium (mg)'],
];

function LogCustomFoodModal({ onClose }) {
  const { workspaceCache } = useAuth();
  const navigate = useNavigate();
  const dialog = useRef(null);
  const entry = useRef(null);
  const saving = useRef(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { dialog.current?.showModal(); }, []);

  function close() {
    if (!saving.current) {
      dialog.current?.close();
      onClose();
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving.current) return;

    const data = new FormData(event.currentTarget);
    const name = data.get('name').trim();
    if (!name) {
      setError('Enter a food name.');
      return;
    }

    saving.current = true;
    setLoading(true);
    setError('');
    try {
      if (!entry.current) {
        const now = new Date();
        entry.current = { id: crypto.randomUUID(), date: dateKey(now), time: timeKey(now) };
      }
      await api.post('/consumption/meal', {
        ...entry.current,
        title: name,
        items: [{
          name, grams: Number(data.get('grams')),
          ...Object.fromEntries(customFoodNutrients.map(([key]) => [key, Number(data.get(key))])),
        }],
      });
      workspaceCache.current.clear();
      window.dispatchEvent(new Event('nutriscan:alerts-updated'));
      navigate('/dashboard', { state: { loggedDate: entry.current.date } });
    } catch (err) {
      setError(err.response?.data?.message || 'Couldn’t log this food. Try again.');
    } finally {
      saving.current = false;
      setLoading(false);
    }
  }

  return (
    <dialog ref={dialog} className="modal-overlay product-dialog" aria-labelledby="custom-food-title"
      onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <section className="modal">
        <div className="modal-header">
          <h2 id="custom-food-title" className="modal-title"><span className="sheet-sticker"><FoodSticker name="avocado" /></span><Tech>Log a custom food</Tech></h2>
          <button className="modal-close" type="button" aria-label="Close custom food form" disabled={loading} onClick={close}><X size={18} /></button>
        </div>
        <p>Enter nutrition for the amount you ate. This entry goes only to your food log.</p>
        {error && <p className="alert-box alert-error" role="alert">{error}</p>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="custom-food-name">Food name</label>
            <input id="custom-food-name" name="name" className="form-input" maxLength={100} required readOnly={loading} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="custom-food-grams">Amount eaten (g)</label>
            <input id="custom-food-grams" name="grams" className="form-input" type="number" min="1" max="5000" step="any" required readOnly={loading} />
          </div>
          <div className="product-nutrition-fields">
            {customFoodNutrients.map(([key, label]) => (
              <div className="form-group" key={key}>
                <label className="form-label" htmlFor={`custom-food-${key}`}>{label}</label>
                <input id={`custom-food-${key}`} name={key} className="form-input" type="number" min="0" max="50000" step="any" required readOnly={loading} />
              </div>
            ))}
          </div>
          <span role="status" className="ns-status">{loading ? 'Saving…' : ''}</span>
          <SmoothButton type="submit" className="btn btn-primary auth-submit" loading={loading}>Log food</SmoothButton>
        </form>
      </section>
    </dialog>
  );
}

function AddProductModal({ onClose, onAdded }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const [form, setForm] = useState({ product_name: '', brand: '', category: '', barcode: '', serving_size: '', calories: '', sugar: '', sodium: '', fat: '', protein: '', carbs: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true); setError('');
    try {
      const r = await api.post('/food-products', form);
      onAdded(r.data);
      onClose();
    } catch (err) { setError(err.response?.data?.message || 'Error adding product'); }
    finally { setLoading(false); }
  };

  return (
    <dialog ref={dialog} className="modal-overlay product-dialog" onCancel={onClose} onClick={e => e.target === e.currentTarget && onClose()}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="product-modal-title">
        <div className="modal-header">
          <h2 id="product-modal-title" className="modal-title"><span className="sheet-sticker"><FoodSticker name="berry" /></span><Tech>Add a food product</Tech></h2>
          <button className="modal-close" type="button" aria-label="Close add product" onClick={onClose}><X size={18} /></button>
        </div>
        {error && <div className="alert-box alert-error" role="alert">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {[['product_name', 'Product Name', 'Maggi Noodles'], ['brand', 'Brand', 'Nestle'], ['category', 'Category', 'Snacks'], ['barcode', 'Barcode', '12345'], ['serving_size', 'Serving Size', '70g']].map(([k, l, ph]) => (
              <div className="form-group" key={k} style={k === 'product_name' ? { gridColumn: '1/-1' } : {}}>
                <label className="form-label" htmlFor={`product-${k}`}>{l}</label>
                <input id={`product-${k}`} className="form-input" value={form[k]} onChange={e => f(k, e.target.value)} placeholder={ph} required={k !== 'barcode'} />
              </div>
            ))}
          </div>
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, marginTop: 4 }}>
            <p className="page-eyebrow">NUTRITION PER SERVING</p>
            <div className="product-nutrition-fields">
              {[['calories', 'Cal (kcal)'], ['sugar', 'Sugar (g)'], ['sodium', 'Sodium (mg)'], ['fat', 'Fat (g)'], ['protein', 'Protein (g)'], ['carbs', 'Carbs (g, optional)']].map(([k, l]) => (
                <div className="form-group" key={k}>
                  <label className="form-label" htmlFor={`product-${k}`}>{l}</label>
                  <input id={`product-${k}`} className="form-input" type="number" min="0" step="any" value={form[k]} onChange={e => f(k, e.target.value)} placeholder={k === 'carbs' ? 'Unknown' : '0'} required={k !== 'carbs'} />
                </div>
              ))}
            </div>
          </div>
          <span role="status" className="ns-status">{loading ? 'Saving…' : ''}</span>
          <SmoothButton type="submit" className="btn btn-primary auth-submit" loading={loading}>Add product</SmoothButton>
        </form>
      </section>
    </dialog>
  );
}

const filters = ['All', 'Trending', 'High Protein', 'Indian Meals', 'Low Carb', 'Saved'];
const notes = {
  Trending: 'Ranked by how often you logged these foods in the last 30 days.',
  'High Protein': 'At least 15 g of protein per serving.',
  'Low Carb': 'Up to 10 g of carbs per serving, where recorded.',
  'Indian Meals': 'Matched by dish name or catalog category.',
  Saved: 'Your saved meals. Quick Add logs the original portion.',
};

export default function FoodProducts() {
  const { user } = useAuth();
  const today = useToday();
  const [products, setProducts] = useState([]);
  const [saved, setSaved] = useState([]);
  const [ranked, setRanked] = useState([]);
  const [filter, setFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showCustomFood, setShowCustomFood] = useState(false);
  const [errors, setErrors] = useState([]);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    setLoading(true);
    Promise.allSettled([getAll('/food-products', { signal }), getAll('/saved-foods', { signal }),
      api.get('/consumption/trending', { signal, params: { date: today } })]).then(results => {
      if (signal.aborted) return;
      const failed = [];
      results.forEach((result, i) => {
        if (result.status === 'fulfilled') [setProducts, setSaved, setRanked][i](result.value.data);
        else failed.push(['catalog', 'saved meals', 'trending foods'][i]);
      });
      setErrors(failed);
      setLoading(false);
    });
    return () => controller.abort();
  }, [today, attempt]);

  const foods = useMemo(() => libraryFoods(products, saved, ranked), [products, saved, ranked]);
  const filtered = useMemo(() => filterFoods(foods, filter, search, category), [foods, filter, search, category]);
  const categories = [...new Set(products.map(p => p.category))].sort();
  const warning = errors.filter(value => value !== 'trending foods' || filter === 'Trending');
  function select(next) { setFilter(next); setCategory(''); }
  function clear() { select('All'); setSearch(''); }
  function added(food) {
    setNotice(food.name + ' added to today’s log.');
    api.get('/consumption/trending', { params: { date: today } }).then(({ data }) => setRanked(data)).catch(() => {});
  }
  return <div className="page sky-tab pantry-page">
    <SkyHeader title="Food Library" badge={<><BookOpen size={15} />{loading ? 'Your collection' : <><Tech counter>{foods.length}</Tech> foods</>}</>} />
    <label className="pantry-search"><Search size={20} />
      <input type="search" placeholder="Find a food, brand or ingredient" aria-label="Search foods, brands or ingredients"
        value={search} onChange={event => setSearch(event.target.value)} />
    </label>
    <PillRow label="Food categories" options={filters} value={filter} onChange={select} />
    <div className="pantry-tools">
      {filter !== 'Saved' && categories.length > 0 && <select aria-label="Product category" value={category} onChange={event => setCategory(event.target.value)}>
        <option value="">All categories</option>{categories.map(c => <option key={c}>{c}</option>)}
      </select>}
      <button className="btn btn-outline" aria-label="Log a custom food" onClick={() => setShowCustomFood(true)}>Custom food</button>
      {!user?.isGuest && <button className="btn btn-primary" onClick={() => setShowModal(true)}><Plus size={15} />Add product</button>}
    </div>
    <div className="tab-head">
      <div><h2>{filter === 'All' ? 'All foods' : filter}</h2>
        <p>{notes[filter] || 'Quick Add logs one serving for today.'}</p>
      </div>
      {!!(category || search || filter !== 'All') && <button type="button" className="text-button" onClick={clear}>Clear filters</button>}
    </div>
    {notice && <p role="status" className="pantry-notice">{notice} <Link to="/log-food">View log</Link></p>}
    {!!warning.length && <p className="alert-box alert-error" role="alert">Couldn’t load {warning.join(', ')}. <button className="text-button" onClick={() => setAttempt(attempt + 1)}>Try again</button></p>}
    <LoadSlot pending={loading} kind="food">{!loading && (filtered.length ? <SavedFoods foods={filtered} onAdded={added} />
        : <section className="tab-card tab-empty">
          <PackageOpen size={32} /><h2>{search || category || filter !== 'All' ? 'No matching foods' : 'Your library is empty'}</h2>
          <p>{filter === 'Saved' ? 'Save a meal after scanning it to find it here.' : filter === 'Trending' ? 'Log a catalog item or saved meal to see it here.' : 'Try another filter, log a custom food, or scan your meal.'}</p>
          <Link className="btn btn-outline" to="/log-food?scan=1">Scan a meal</Link>
        </section>)}</LoadSlot>
    {showModal && <AddProductModal onClose={() => setShowModal(false)} onAdded={p => { window.dispatchEvent(new CustomEvent('nutriscan:toast', { detail: 'Saved' })); clear(); setProducts(prev => [p, ...prev]); }} />}
    {showCustomFood && <LogCustomFoodModal onClose={() => setShowCustomFood(false)} />}
  </div>;
}
