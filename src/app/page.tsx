'use client';

import { useEffect, useMemo, useState } from 'react';
import { calculateScore } from '@/lib/scoring.js';

type Nutrients = {
  sugars_100g?: number;
  salt_100g?: number;
  saturated_fat_100g?: number;
};

type ProductView = {
  barcode: string;
  name: string;
  brand?: string;
  nutrients: Nutrients;
  nutriscoreGrade?: string;
  novaGroup?: number | null;
  additivesCount?: number | null;
  ingredientsCount?: number | null;
};

type HistoryEntry = {
  barcode: string;
  name: string;
  grade: string;
  timestamp: number;
};

const defaultManual = {
  name: '',
  sugars_100g: '',
  salt_100g: '',
  saturated_fat_100g: '',
  novaGroup: '',
  ingredientsCount: '',
  additivesCount: '',
};

export default function HomePage() {
  const [barcode, setBarcode] = useState('');
  const [product, setProduct] = useState<ProductView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [manualFields, setManualFields] = useState(defaultManual);
  const [allowManual, setAllowManual] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const stored = window.localStorage.getItem('scan-history');
    if (stored) {
      try {
        setHistory(JSON.parse(stored));
      } catch (err) {
        console.warn('Could not parse history', err);
      }
    }
  }, []);

  const score = useMemo(() => {
    if (!product) return null;
    return calculateScore({
      nutriscoreGrade: product.nutriscoreGrade,
      nutrients: product.nutrients,
      novaGroup: product.novaGroup,
      additivesCount: product.additivesCount,
      ingredientsCount: product.ingredientsCount,
    });
  }, [product]);

  const redFlags = score?.redFlags ?? { sugar: false, salt: false, saturatedFat: false };

  const saveHistory = (entry: HistoryEntry) => {
    if (typeof window === 'undefined') return;
    const next = [entry, ...history].slice(0, 10);
    setHistory(next);
    window.localStorage.setItem('scan-history', JSON.stringify(next));
  };

  const parseNumber = (value: string) => {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : undefined;
  };

  const handleSearch = async (incomingBarcode?: string) => {
    const trimmed = (incomingBarcode ?? barcode).trim();
    if (!trimmed) {
      setError('Enter a barcode to search.');
      return;
    }

    setLoading(true);
    setError('');
    setAllowManual(false);
    setProduct(null);

    try {
      const response = await fetch(`https://world.openfoodfacts.org/api/v0/product/${trimmed}.json`);
      if (!response.ok) {
        throw new Error('request failed');
      }
      const data = await response.json();
      if (data.status === 0) {
        setError('Product not found. You can enter details manually.');
        setAllowManual(true);
        return;
      }
      const apiProduct = data.product;
      const mapped: ProductView = {
        barcode: trimmed,
        name: apiProduct.product_name || 'Unnamed product',
        brand: apiProduct.brands,
        nutrients: {
          sugars_100g: apiProduct.nutriments?.sugars_100g,
          salt_100g: apiProduct.nutriments?.salt_100g ?? apiProduct.nutriments?.sodium_100g,
          saturated_fat_100g: apiProduct.nutriments?.['saturated-fat_100g'],
        },
        nutriscoreGrade: apiProduct.nutriscore_grade,
        novaGroup: apiProduct.nova_group,
        additivesCount: apiProduct.additives_n,
        ingredientsCount: apiProduct.ingredients_n,
      };
      setProduct(mapped);
      const mappedScore = calculateScore({
        nutriscoreGrade: mapped.nutriscoreGrade,
        nutrients: mapped.nutrients,
        novaGroup: mapped.novaGroup,
        additivesCount: mapped.additivesCount,
        ingredientsCount: mapped.ingredientsCount,
      });
      saveHistory({
        barcode: mapped.barcode,
        name: mapped.name,
        grade: mappedScore.grade,
        timestamp: Date.now(),
      });
    } catch (err) {
      console.error(err);
      setError('Could not reach Open Food Facts. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleManualSubmit = () => {
    if (!manualFields.name) {
      setError('Add a name for the product.');
      return;
    }
    const nutrients: Nutrients = {
      sugars_100g: parseNumber(manualFields.sugars_100g as string),
      salt_100g: parseNumber(manualFields.salt_100g as string),
      saturated_fat_100g: parseNumber(manualFields.saturated_fat_100g as string),
    };
    const fallbackProduct: ProductView = {
      barcode: barcode || 'manual',
      name: manualFields.name,
      brand: undefined,
      nutrients,
      nutriscoreGrade: undefined,
      novaGroup: parseNumber(manualFields.novaGroup as string) ?? null,
      additivesCount: parseNumber(manualFields.additivesCount as string) ?? null,
      ingredientsCount: parseNumber(manualFields.ingredientsCount as string) ?? null,
    };
    setProduct(fallbackProduct);
    const result = calculateScore({
      nutriscoreGrade: fallbackProduct.nutriscoreGrade,
      nutrients: fallbackProduct.nutrients,
      novaGroup: fallbackProduct.novaGroup ?? undefined,
      additivesCount: fallbackProduct.additivesCount ?? undefined,
      ingredientsCount: fallbackProduct.ingredientsCount ?? undefined,
    });
    saveHistory({
      barcode: fallbackProduct.barcode,
      name: fallbackProduct.name,
      grade: result.grade,
      timestamp: Date.now(),
    });
    setError('');
  };

  const renderRedFlag = (flag: boolean, label: string) => (
    <span className={flag ? 'red-flag' : 'small'}>
      {flag ? 'High ' : 'OK '} {label}
    </span>
  );

  return (
    <div>
      <h1>Food Check</h1>
      <p className="small">Barcode-first lookup for EU packaged foods using Open Food Facts.</p>

      <section>
        <label htmlFor="barcode">Scan or enter a barcode (EAN)</label>
        <input
          id="barcode"
          placeholder="e.g. 737628064502"
          value={barcode}
          onChange={(e) => setBarcode(e.target.value)}
        />
        <div className="flex-row">
          <button onClick={() => handleSearch()} disabled={loading}>
            {loading ? 'Searching…' : 'Search'}
          </button>
          <button
            type="button"
            onClick={() => setAllowManual(true)}
            style={{ background: '#1e293b' }}
          >
            Manual entry
          </button>
        </div>
        {error && <p className="red-flag" style={{ marginTop: 8 }}>{error}</p>}
      </section>

      {allowManual && (
        <section>
          <h2>Manual entry</h2>
          <p className="small">If the barcode is missing, add per-100g values to score the product.</p>
          <label>Name</label>
          <input
            value={manualFields.name}
            onChange={(e) => setManualFields({ ...manualFields, name: e.target.value })}
            placeholder="Product name"
          />
          <div className="flex-row">
            <div style={{ flex: 1, minWidth: 200 }}>
              <label>Sugar (g per 100g)</label>
              <input
                value={manualFields.sugars_100g}
                onChange={(e) => setManualFields({ ...manualFields, sugars_100g: e.target.value })}
                inputMode="decimal"
              />
            </div>
            <div style={{ flex: 1, minWidth: 200 }}>
              <label>Salt (g per 100g)</label>
              <input
                value={manualFields.salt_100g}
                onChange={(e) => setManualFields({ ...manualFields, salt_100g: e.target.value })}
                inputMode="decimal"
              />
            </div>
            <div style={{ flex: 1, minWidth: 200 }}>
              <label>Saturated fat (g per 100g)</label>
              <input
                value={manualFields.saturated_fat_100g}
                onChange={(e) => setManualFields({ ...manualFields, saturated_fat_100g: e.target.value })}
                inputMode="decimal"
              />
            </div>
          </div>
          <div className="flex-row">
            <div style={{ flex: 1, minWidth: 180 }}>
              <label>NOVA group (optional)</label>
              <input
                value={manualFields.novaGroup}
                onChange={(e) => setManualFields({ ...manualFields, novaGroup: e.target.value })}
                placeholder="1-4"
              />
            </div>
            <div style={{ flex: 1, minWidth: 180 }}>
              <label>Ingredients count (optional)</label>
              <input
                value={manualFields.ingredientsCount}
                onChange={(e) => setManualFields({ ...manualFields, ingredientsCount: e.target.value })}
                placeholder="e.g. 8"
              />
            </div>
            <div style={{ flex: 1, minWidth: 180 }}>
              <label>Additives count (optional)</label>
              <input
                value={manualFields.additivesCount}
                onChange={(e) => setManualFields({ ...manualFields, additivesCount: e.target.value })}
                placeholder="e.g. 2"
              />
            </div>
          </div>
          <button onClick={handleManualSubmit}>Score manual data</button>
        </section>
      )}

      {product && score && (
        <section>
          <h2>Result</h2>
          <p className="small">
            {product.name}
            {product.brand ? ` · ${product.brand}` : ''}
            {product.barcode ? ` · ${product.barcode}` : ''}
          </p>
          <div className="flex-row" style={{ alignItems: 'center' }}>
            <div className="score">{score.grade}</div>
            <div className="small">Summary score (A–E)</div>
          </div>

          <div className="flex-row" style={{ marginTop: 12 }}>
            {renderRedFlag(redFlags.sugar, 'sugar')}
            {renderRedFlag(redFlags.salt, 'salt')}
            {renderRedFlag(redFlags.saturatedFat, 'saturated fat')}
          </div>

          <div style={{ marginTop: 12 }}>
            <div className="tag">
              Ultra-processed indicator: {score.novaGroup ? `NOVA ${score.novaGroup}` : 'Unknown'}
            </div>
          </div>

          <div style={{ marginTop: 12 }}>
            <h3>Why this score</h3>
            <ul>
              {score.drivers.map((driver, idx) => (
                <li key={idx} className="small">
                  {driver}
                </li>
              ))}
            </ul>
          </div>

          <div style={{ marginTop: 12 }}>
            <h3>Nutrients per 100g</h3>
            <ul>
              <li className="small">Sugar: {product.nutrients.sugars_100g ?? 'n/a'} g</li>
              <li className="small">Salt: {product.nutrients.salt_100g ?? 'n/a'} g</li>
              <li className="small">Saturated fat: {product.nutrients.saturated_fat_100g ?? 'n/a'} g</li>
            </ul>
          </div>
        </section>
      )}

      <section>
        <h2>Recent scans</h2>
        {history.length === 0 && <p className="small">No scans yet.</p>}
        <ul className="history-list">
          {history.map((entry) => (
            <li key={`${entry.barcode}-${entry.timestamp}`} className="history-item">
              <div>
                <div>{entry.name}</div>
                <div className="small">{entry.barcode} · Grade {entry.grade}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBarcode(entry.barcode);
                  handleSearch(entry.barcode);
                }}
                style={{ background: '#0f766e' }}
              >
                Load
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
