import { useEffect, useRef, useState } from 'react';
import { MapPin, LoaderCircle } from 'lucide-react';

export type AddressSuggestion = {
  id: string;
  streetAddress: string;
  city: string;
  state: string;
  zip: string;
  label: string;
};

type PhotonFeature = { properties?: Record<string, unknown> };
type SearchStatus = 'idle' | 'loading' | 'results' | 'empty' | 'error';

const STATE_CODES: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA',
  colorado: 'CO', connecticut: 'CT', delaware: 'DE', 'district of columbia': 'DC',
  florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL',
  indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA',
  maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN',
  mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV',
  'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY',
  'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK',
  oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
  'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT',
  virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
};

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function stateAbbreviation(value: string) {
  const normalized = value.trim();
  if (/^[a-z]{2}$/i.test(normalized)) return normalized.toUpperCase();
  return STATE_CODES[normalized.toLowerCase().replace(/[.,]/g, '')] ?? '';
}

function parseSuggestion(feature: PhotonFeature, index: number): AddressSuggestion | null {
  const properties = feature.properties ?? {};
  const houseNumber = text(properties.housenumber);
  const street = text(properties.street) || text(properties.name);
  const streetAddress = [houseNumber, street].filter(Boolean).join(' ');
  const city = text(properties.city) || text(properties.locality);
  const rawState = text(properties.state);
  const state = stateAbbreviation(rawState || text(properties.statecode));
  const zip = text(properties.postcode).match(/\d{5}/)?.[0] ?? '';

  if (!streetAddress) return null;

  const label = [streetAddress, city, rawState || state, zip].filter(Boolean).join(', ');
  const id = `${text(properties.osm_type) || 'place'}-${String(properties.osm_id ?? index)}`;

  return { id, streetAddress, city, state, zip, label };
}

export function AddressAutocomplete({
  value,
  error,
  onChange,
  onSelect,
}: {
  value: string;
  error?: string;
  onChange: (value: string) => void;
  onSelect: (suggestion: AddressSuggestion) => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [status, setStatus] = useState<SearchStatus>('idle');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const blurTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (blurTimer.current !== null) window.clearTimeout(blurTimer.current);
  }, []);

  useEffect(() => {
    const query = searchQuery.trim();
    setSuggestions([]);
    setActiveIndex(-1);

    if (query.length < 4) {
      setStatus('idle');
      setOpen(false);
      return;
    }

    const controller = new AbortController();
    setStatus('loading');
    setOpen(true);
    const timer = window.setTimeout(async () => {
      const requestTimeout = window.setTimeout(() => {
        if (controller.signal.aborted) return;
        controller.abort();
        setStatus('error');
        setOpen(true);
      }, 9000);
      try {
        const url = new URL('https://photon.komoot.io/api/');
        url.searchParams.set('q', query);
        url.searchParams.set('countrycode', 'US');
        url.searchParams.set('limit', '5');
        url.searchParams.set('lang', 'en');

        const response = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) throw new Error(`Address search returned ${response.status}.`);
        const result = await response.json() as { features?: PhotonFeature[] };
        if (controller.signal.aborted) return;

        const matches = (Array.isArray(result.features) ? result.features : [])
          .map(parseSuggestion)
          .filter((suggestion): suggestion is AddressSuggestion => suggestion !== null)
          .slice(0, 5);
        setSuggestions(matches);
        setStatus(matches.length > 0 ? 'results' : 'empty');
        setOpen(true);
      } catch {
        if (controller.signal.aborted) return;
        setStatus('error');
        setOpen(true);
      } finally {
        window.clearTimeout(requestTimeout);
      }
    }, 400);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const select = (suggestion: AddressSuggestion) => {
    onSelect(suggestion);
    setSearchQuery('');
    setSuggestions([]);
    setStatus('idle');
    setOpen(false);
    setActiveIndex(-1);
  };

  const menuVisible = open && status !== 'idle';
  const describedBy = [error ? 'address-error' : '', 'address-helper'].filter(Boolean).join(' ');

  return (
    <div className="address-autocomplete">
      <input
        id="address"
        name="address"
        type="text"
        autoComplete="street-address"
        value={value}
        placeholder="123 Juniper Lane"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={menuVisible}
        aria-controls="address-suggestions"
        aria-activedescendant={activeIndex >= 0 ? `address-suggestion-${activeIndex}` : undefined}
        aria-invalid={!!error}
        aria-describedby={describedBy}
        data-testid="input-address"
        onFocus={() => {
          if (blurTimer.current !== null) window.clearTimeout(blurTimer.current);
          if (searchQuery.trim().length >= 4) setOpen(true);
        }}
        onBlur={() => {
          blurTimer.current = window.setTimeout(() => {
            blurTimer.current = null;
            setOpen(false);
            setSearchQuery('');
            setActiveIndex(-1);
          }, 160);
        }}
        onChange={(event) => {
          const nextValue = event.currentTarget.value;
          setSearchQuery(nextValue);
          setOpen(nextValue.trim().length >= 4);
          onChange(nextValue);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && suggestions.length > 0) {
            event.preventDefault();
            setOpen(true);
            setActiveIndex((current) => (current + 1) % suggestions.length);
          } else if (event.key === 'ArrowUp' && suggestions.length > 0) {
            event.preventDefault();
            setOpen(true);
            setActiveIndex((current) => (current <= 0 ? suggestions.length - 1 : current - 1));
          } else if (event.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
            event.preventDefault();
            select(suggestions[activeIndex]);
          } else if (event.key === 'Escape') {
            setOpen(false);
            setSearchQuery('');
            setActiveIndex(-1);
          }
        }}
      />
      {error && <span className="field-error" id="address-error">{error}</span>}
      <span className="address-helper" id="address-helper">
        Suggestions by <a href="https://photon.komoot.io/" target="_blank" rel="noreferrer">Photon</a>.
        Typed address text is sent for matching; data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>.
      </span>

      {menuVisible && (
        <div className="address-suggestion-menu" id="address-suggestions" role="listbox" aria-label="Address suggestions">
          {status === 'loading' && (
            <div className="address-suggestion-status" role="status"><LoaderCircle size={14} className="address-spinner" /> Searching addresses…</div>
          )}
          {status === 'empty' && <div className="address-suggestion-status" role="status">No matches found. You can still enter the address manually.</div>}
          {status === 'error' && <div className="address-suggestion-status" role="status">Suggestions are unavailable. You can still enter the address manually.</div>}
          {suggestions.map((suggestion, index) => (
            <button
              type="button"
              role="option"
              id={`address-suggestion-${index}`}
              aria-selected={activeIndex === index}
              className={`address-suggestion ${activeIndex === index ? 'active' : ''}`}
              key={suggestion.id}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => select(suggestion)}
            >
              <MapPin size={15} aria-hidden="true" />
              <span><strong>{suggestion.streetAddress}</strong><small>{suggestion.label.split(', ').slice(1).join(', ')}</small></span>
            </button>
          ))}
          <div className="address-suggestion-attribution">
            Suggestions by Photon · © OpenStreetMap contributors
          </div>
        </div>
      )}
    </div>
  );
}
