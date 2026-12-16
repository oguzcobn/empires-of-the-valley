import { useEffect, useState } from 'react';
import type { CSSProperties, ReactElement } from 'react';
import { useApp } from '../app/store';
import type { Difficulty, GameMode } from '../game/core/types';
import { DIFFICULTY_RULES } from '../game/data/difficulty';
import { isPlayableStyle } from '../game/data/architecture';
import type { PlayableStyle } from '../game/data/architecture';
import { MonumentPreview } from './MonumentPreview';
import { CITIES, cityForCulture } from '../game/data/cities';
import type { CityId } from '../game/data/cities';
import { t } from '../i18n';
import { Modal } from './common';
import { PanelHost } from './Panels';
import { Toasts, ConfirmDialog } from './Overlays';
import trabzonVista from '../assets/images/city_vista_trabzon_1797427053695.jpg';
import edinburghVista from '../assets/images/city_vista_edinburgh_1797427053498.jpg';
import kyotoVista from '../assets/images/city_vista_kyoto_1797427054350.jpg';
import pragueVista from '../assets/images/city_vista_prague_1797427057364.jpg';

const randomSeed = (): number => Math.floor(Math.random() * 900000) + 100000;

interface CityShowcaseMeta {
  vista: string;
  architecture: string;
  summary: string;
  highlights: string;
  accent: string;
}

const CITY_SHOWCASE: Record<CityId, CityShowcaseMeta> = {
  trabzon: {
    vista: trabzonVista,
    architecture: 'Karadeniz & Osmanlı Mimarisi',
    summary: 'Sümela yamaçlarından turkuaz kıyı limanına uzanan kiremit çatılı konaklar, taş surlar ve bereketli vadiler.',
    highlights: 'Sümela Manastırı · Akçaabat · Maçka · Araklı',
    accent: '#c97b2c',
  },
  edinburgh: {
    vista: edinburghVista,
    architecture: 'İskoç & Gürcü Taş Mimarisi',
    summary: 'Bazalt kayalıklar üzerindeki kale, Gotik kuleler, bal rengi taş caddeler ve kuzey limanına açılan meydanlar.',
    highlights: 'Scott Monument · Leith · Portobello · Morningside',
    accent: '#4a7ba7',
  },
  kyoto: {
    vista: kyotoVista,
    architecture: 'Geleneksel Japon Ahşap Mimarisi',
    summary: 'Altın Köşk yansımaları, kiraz çiçekleriyle bezeli kanallar, kızıl torii kapıları ve ahşap machiya sokakları.',
    highlights: 'Gion · Higashiyama · Arashiyama · Fushimi',
    accent: '#c85a6a',
  },
  prague: {
    vista: pragueVista,
    architecture: 'Orta Çağ & Barok Avrupa Mimarisi',
    summary: 'Vltava nehrini aşan taş kemerli köprü, Gotik katedral kuleleri, saat kulesi ve kırmızı çatılı tarihî mahalleler.',
    highlights: 'Stare Mesto · Mala Strana · Hradcany · Vysehrad',
    accent: '#b85d34',
  },
};

const CITY_ORDER: CityId[] = ['trabzon', 'edinburgh', 'kyoto', 'prague'];

const TITLE_MOTES = [
  { left: '14%', size: 5, delay: '0s', duration: '11s' },
  { left: '28%', size: 3, delay: '2.4s', duration: '14s' },
  { left: '42%', size: 6, delay: '1.1s', duration: '12s' },
  { left: '57%', size: 4, delay: '3.6s', duration: '15s' },
  { left: '71%', size: 5, delay: '0.6s', duration: '13s' },
  { left: '84%', size: 4, delay: '4.2s', duration: '11.5s' },
  { left: '64%', size: 3, delay: '5.5s', duration: '16s' },
  { left: '35%', size: 4, delay: '6.1s', duration: '13.5s' },
];

function NewGameDialog({ mode, onClose }: { mode: GameMode; onClose: () => void }): ReactElement {
  const startNewGame = useApp((s) => s.startNewGame);
  const [seedText, setSeedText] = useState(String(randomSeed()));
  const [culture, setCulture] = useState<PlayableStyle>('turkish');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [failedVistas, setFailedVistas] = useState<Partial<Record<CityId, boolean>>>({});
  const seed = Number(seedText);
  const valid = /^\d{1,9}$/.test(seedText);

  const selectedCityId = cityForCulture(culture);
  const selectedCity = CITIES[selectedCityId];
  const selectedMeta = CITY_SHOWCASE[selectedCityId];

  const markVistaFailed = (id: CityId): void => {
    setFailedVistas((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  };

  return (
    <Modal title={t(mode === 'campaign' ? 'newGame.campaign' : 'newGame.sandbox')} onClose={onClose} wide>
      <p className="newgame-lead">{t(mode === 'campaign' ? 'newGame.campaignDesc' : 'newGame.sandboxDesc')}</p>
      <label className="field">
        <span>{t('newGame.seed')}</span>
        <span className="seed-row">
          <input
            className="input"
            inputMode="numeric"
            value={seedText}
            onChange={(e) => setSeedText(e.target.value.trim())}
            aria-invalid={!valid}
            data-testid="seed-input"
          />
          <button type="button" className="btn" onClick={() => setSeedText(String(randomSeed()))}>
            {t('newGame.random')}
          </button>
        </span>
      </label>
      <p className={`hint ${valid ? '' : 'warn'}`}>{t(valid ? 'newGame.seedHint' : 'newGame.seedInvalid')}</p>

      <fieldset className="field plain">
        <legend>{t('city.selectTitle')}</legend>
        <p className="hint">{t('city.startNote')}</p>

        <div
          key={selectedCityId}
          className={`city-spotlight city-spotlight-${selectedCityId}`}
          style={{ '--city-accent': selectedMeta.accent } as CSSProperties}
        >
          {!failedVistas[selectedCityId] ? (
            <img
              className="city-spotlight-img"
              src={selectedMeta.vista}
              alt={`${selectedCity.name} gelişmiş şehir manzarası`}
              referrerPolicy="no-referrer"
              onError={() => markVistaFailed(selectedCityId)}
            />
          ) : (
            <div className="city-spotlight-fallback" aria-hidden="true">
              <MonumentPreview cityId={selectedCityId} />
            </div>
          )}
          <div className="city-spotlight-scrim" aria-hidden="true" />
          <div className="city-spotlight-copy">
            <div className="city-spotlight-kicker">
              <span>{selectedMeta.architecture}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedCity.leader}</span>
            </div>
            <h3>{selectedCity.name}</h3>
            <p>{selectedMeta.summary}</p>
          </div>
        </div>

        <div className="culture-pick city-pick" role="group" aria-label={t('city.selectTitle')}>
          {CITY_ORDER.map((id, idx) => {
            const city = CITIES[id];
            const meta = CITY_SHOWCASE[id];
            const selected = culture === city.culture;
            return (
              <button
                key={id}
                type="button"
                className={`culture-card city-card city-${id}`}
                style={
                  {
                    '--card-idx': idx,
                    '--city-accent': meta.accent,
                  } as CSSProperties
                }
                aria-pressed={selected}
                onClick={() => {
                  if (isPlayableStyle(city.culture)) setCulture(city.culture);
                }}
                data-testid={`culture-${city.culture}`}
              >
                <span className="city-vista-frame">
                  {!failedVistas[id] ? (
                    <img
                      className="city-vista-img"
                      src={meta.vista}
                      alt={`${city.name} gelişmiş mimari manzarası`}
                      referrerPolicy="no-referrer"
                      onError={() => markVistaFailed(id)}
                    />
                  ) : (
                    <span className="city-vista-fallback">
                      <MonumentPreview cityId={id} />
                    </span>
                  )}
                  <span className="city-vista-scrim" aria-hidden="true" />
                  <span className="city-vista-arch">{meta.architecture}</span>
                  {selected && (
                    <span className="city-selected-mark" aria-hidden="true">
                      ✓
                    </span>
                  )}
                </span>
                <span className="city-card-body">
                  <h4>{city.name}</h4>
                  <span className="muted">{city.leaderTitle}</span>
                  <strong>{city.leader}</strong>
                  <small>{meta.highlights}</small>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="field plain" data-testid="difficulty-picker">
        <legend>Zorluk seviyesi</legend>
        <div className="segmented" role="group" aria-label="Zorluk seviyesi">
          {(['easy', 'normal', 'hard'] as Difficulty[]).map((id) => (
            <button
              key={id}
              type="button"
              className={`btn ${difficulty === id ? 'active' : ''}`}
              aria-pressed={difficulty === id}
              onClick={() => setDifficulty(id)}
              data-testid={`difficulty-${id}`}
            >
              {DIFFICULTY_RULES[id].label}
            </button>
          ))}
        </div>
        <p className="hint">
          {DIFFICULTY_RULES[difficulty].description}. Oyun hızını 1×, 2× veya 4× seçerek zamanı ayrıca hızlandırabilirsin.
        </p>
      </fieldset>
      <div className="actions">
        <button type="button" className="btn" onClick={onClose}>
          {t('ui.cancel')}
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!valid}
          onClick={() => startNewGame(mode, seed, culture, difficulty)}
          data-testid="start-game"
        >
          {t('newGame.start')}
        </button>
      </div>
    </Modal>
  );
}

export function TitleScreen(): ReactElement {
  const slots = useApp((s) => s.slots);
  const { refreshSlots, continueLatest, openPanel } = useApp.getState();
  const [newGame, setNewGame] = useState<GameMode | null>(null);
  useEffect(() => {
    void refreshSlots();
  }, [refreshSlots]);
  const hasSave = slots.length > 0;
  return (
    <main className="title-screen">
      <div className="title-art" aria-hidden="true" />
      <div className="title-motes" aria-hidden="true">
        {TITLE_MOTES.map((mote, index) => (
          <span
            key={index}
            className="title-mote"
            style={
              {
                left: mote.left,
                width: `${mote.size}px`,
                height: `${mote.size}px`,
                animationDelay: mote.delay,
                animationDuration: mote.duration,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="title-card">
        <h1>
          Empires <span>of the</span> Valley
        </h1>
        <p className="tagline">{t('title.tagline')}</p>
        <div className="title-menu">
          <button
            className="btn primary big"
            onClick={() => setNewGame('campaign')}
            data-testid="new-campaign"
          >
            {t('title.newCampaign')}
          </button>
          <button className="btn big" onClick={() => setNewGame('sandbox')} data-testid="new-sandbox">
            {t('title.sandbox')}
          </button>
          <button
            className="btn big"
            disabled={!hasSave}
            onClick={() => void continueLatest()}
            title={hasSave ? undefined : t('title.noSave')}
            data-testid="continue"
          >
            {t('title.continue')}
          </button>
          <button className="btn big" onClick={() => openPanel('saves')} data-testid="open-load">
            {t('title.load')}
          </button>
          <button className="btn big" onClick={() => openPanel('settings')}>
            {t('panel.settings')}
          </button>
          <button className="btn big" onClick={() => openPanel('credits')}>
            {t('title.credits')}
          </button>
        </div>
      </div>
      {newGame && <NewGameDialog mode={newGame} onClose={() => setNewGame(null)} />}
      <PanelHost game={null} />
      <ConfirmDialog />
      <Toasts />
    </main>
  );
}
