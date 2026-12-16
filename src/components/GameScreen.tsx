import { memo, useEffect, useRef, useState } from 'react';
import { PersonCard } from './PersonCard';
import type { CSSProperties, MouseEvent as ReactMouseEvent, ReactElement } from 'react';
import { useApp } from '../app/store';
import { playSfx } from '../app/audio';
import { calendar, clockHour } from '../game/core/time';
import { resolveEffectiveHour, type LightingPreset } from '../game/rendering/cinematicFx';
import { atmosphereFor, nightFactor, weatherFor } from '../game/rendering/weather';
import type { GameState } from '../game/core/types';
import { defOf } from '../game/data/buildings';
import { homeProvince } from '../game/systems/economy';
import { DEFENSE_THRESHOLD, surpriseTimeline } from '../game/systems/citySurprises';
import { BuildCatalog } from './BuildCatalog';
import { Inspector } from './Inspector';
import {
  AlertsList,
  ChapterDialog,
  ConfirmDialog,
  InfoStrip,
  IntroDialog,
  PerfOverlay,
  Toasts,
} from './Overlays';
import { PanelHost } from './Panels';
import { QuestTracker } from './QuestTracker';
import { Toolbar } from './Toolbar';
import { CityNews } from './CityNews';
import { TopHud } from './TopHud';
import { ValleyCanvas, getRenderer } from './ValleyCanvas';

/** Clickable overview map rendered on a lightweight 2D canvas (avoids 1,000+ SVG DOM nodes). */
const RadarMinimap = memo(function RadarMinimap({ game }: { game: GameState }): ReactElement {
  const focusOn = useApp((s) => s.focusOn);
  const selectedId = useApp((s) => s.selectedBuildingId);
  const openPanel = useApp((s) => s.openPanel);
  const province = homeProvince(game);
  const { width, height, tiles, buildings } = province;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const terrainRef = useRef<HTMLCanvasElement | null>(null);

  // Cache static terrain + roads into an offscreen pixel buffer whenever tiles change.
  useEffect(() => {
    const off = terrainRef.current ?? document.createElement('canvas');
    terrainRef.current = off;
    const scale = 3;
    const cw = width * scale;
    const ch = height * scale;
    if (off.width !== cw || off.height !== ch) {
      off.width = cw;
      off.height = ch;
    }
    const ctx = off.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#4e7942';
    ctx.fillRect(0, 0, cw, ch);
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i]!;
      const x = (i % width) * scale;
      const y = Math.floor(i / width) * scale;
      if (tile.road) {
        ctx.fillStyle = tile.paved ? '#5c6270' : '#c8ad7c';
        ctx.fillRect(x, y, scale, scale);
        continue;
      }
      const color =
        tile.terrain === 'water' || tile.terrain === 'lake'
          ? '#2e7da8'
          : tile.terrain === 'forest'
            ? '#2d572a'
            : tile.terrain === 'stone' || tile.terrain === 'rocky' || tile.terrain === 'mountain'
              ? '#858a8e'
              : tile.terrain === 'sand'
                ? '#dbc68f'
                : tile.terrain === 'hill' || tile.terrain === 'terrace'
                  ? '#7a9051'
                  : null;
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, scale, scale);
      }
    }
  }, [tiles, width, height]);

  // Composite cached terrain + current building footprints onto the visible canvas.
  useEffect(() => {
    const canvas = canvasRef.current;
    const terrain = terrainRef.current;
    if (!canvas || !terrain) return;
    const scale = 3;
    const cw = width * scale;
    const ch = height * scale;
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(terrain, 0, 0);
    for (const building of buildings) {
      const [bw, bh] = defOf(building).footprint;
      const selected = building.id === selectedId;
      ctx.fillStyle = selected
        ? '#ffd54f'
        : building.definitionId === 'town_center'
          ? '#e89524'
          : building.definitionId === 'shipyard' || building.definitionId === 'airport'
            ? '#38bdf8'
            : building.definitionId === 'hotel'
              ? '#a78bfa'
              : '#f4e8ce';
      const rx = building.x * scale;
      const ry = building.y * scale;
      const rw = Math.max(1.4, bw) * scale;
      const rh = Math.max(1.4, bh) * scale;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = selected ? '#ffffff' : '#2a2117';
      ctx.lineWidth = selected ? 1.8 : 0.8;
      ctx.strokeRect(rx, ry, rw, rh);
    }
  }, [tiles, buildings, selectedId, width, height]);

  const handleMapClick = (e: ReactMouseEvent<HTMLCanvasElement>): void => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const yRatio = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    focusOn(Math.min(width - 1, Math.floor(xRatio * width)), Math.min(height - 1, Math.floor(yRatio * height)));
  };

  const handleMapKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>): void => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      focusOn(Math.floor(width / 2), Math.floor(height / 2));
    }
  };

  return (
    <section className="card radar-minimap" aria-label="Vadi radar mini haritası">
      <div className="radar-head">
        <span>🧭 <b>Vadi radarı</b> ({width}×{height})</span>
        <button type="button" className="btn small" onClick={() => openPanel('world')} title="Bölge ve dünya haritası">
          Harita
        </button>
      </div>
      <canvas
        ref={canvasRef}
        className="radar-svg"
        onClick={handleMapClick}
        onKeyDown={handleMapKeyDown}
        role="button"
        tabIndex={0}
        aria-label="Vadi mini haritası. Tıklayarak kamerayı o noktaya taşı."
      />
    </section>
  );
});

/** Keyboard shortcuts. Ignored while typing in a field; Esc always backs out one level. */
function useShortcuts(
  photoModeRef: { current: boolean },
  onTogglePhoto: () => void,
  onExitPhoto: () => void,
): void {
  const toggleRef = useRef(onTogglePhoto);
  const exitRef = useRef(onExitPhoto);
  useEffect(() => {
    toggleRef.current = onTogglePhoto;
    exitRef.current = onExitPhoto;
  }, [onTogglePhoto, onExitPhoto]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')
      )
        return;
      if (e.key === ' ' && target && (target.tagName === 'BUTTON' || target.getAttribute('role') === 'button'))
        return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const s = useApp.getState();
      if (!s.game) return;
      const modal = s.panel !== null || s.confirm !== null || s.introOpen || s.chapterDialog;
      if (e.key === 'Escape') {
        if (photoModeRef.current) exitRef.current();
        else if (s.confirm) s.ask(null);
        else if (s.introOpen) s.closeIntro();
        else if (s.chapterDialog) s.closeChapterDialog();
        else if (s.panel) s.openPanel(null);
        else if (s.tool.kind !== 'select') s.setTool({ kind: 'select' });
        else if (s.buildOpen) s.toggleBuild(false);
        else s.select(null);
        return;
      }
      if (e.key === 'F3') {
        e.preventDefault();
        s.updateSettings({ showPerf: !s.settings.showPerf });
        return;
      }
      if (modal) return;
      const key = e.key.toLowerCase();
      if (key === 'h') {
        e.preventDefault();
        toggleRef.current();
        return;
      }
      if (key === 'v') {
        s.updateSettings({ muted: !s.settings.muted });
        return;
      }
      const pan = 60;
      if (e.code === 'Space') {
        e.preventDefault();
        s.togglePause();
      } else if (key === '1') s.dispatch({ type: 'setGameSpeed', speed: 1 });
      else if (key === '2') s.dispatch({ type: 'setGameSpeed', speed: 2 });
      else if (key === '3' || key === '4') s.dispatch({ type: 'setGameSpeed', speed: 4 });
      else if (key === 'b') s.toggleBuild();
      else if (key === 'r') s.setTool(s.tool.kind === 'road' ? { kind: 'select' } : { kind: 'road' });
      else if (key === 'p') s.setTool(s.tool.kind === 'pave' ? { kind: 'select' } : { kind: 'pave' });
      else if (key === 't') s.setTool(s.tool.kind === 'terrace' ? { kind: 'select' } : { kind: 'terrace' });
      else if (key === 'x') s.setTool(s.tool.kind === 'demolish' ? { kind: 'select' } : { kind: 'demolish' });
      else if (key === 'm') s.openPanel('world');
      else if (key === 'g') s.setTool(s.tool.kind === 'army' ? { kind: 'select' } : { kind: 'army' });
      else if (key === '+' || key === '=') getRenderer()?.zoomBy(1.2);
      else if (key === '-' || key === '_') getRenderer()?.zoomBy(1 / 1.2);
      else if (key === 'home') getRenderer()?.resetCamera();
      else if (key === 'q') s.rotateCamera(-1);
      else if (key === 'e') s.rotateCamera(1);
      else if (key === 'arrowleft' || key === 'a') getRenderer()?.panBy(pan, 0);
      else if (key === 'arrowright' || key === 'd') getRenderer()?.panBy(-pan, 0);
      else if (key === 'arrowup' || key === 'w') getRenderer()?.panBy(0, pan);
      else if (key === 'arrowdown' || key === 's') getRenderer()?.panBy(0, -pan);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [photoModeRef]);
}

function SurpriseMarker({ game }: { game: GameState }): ReactElement | null {
  const event = game.surprise;
  const focusOn = useApp((s) => s.focusOn);
  if (!event) return null;
  const timeline = surpriseTimeline(event);
  const age = game.tick - event.startedAt;
  const traveling = age < timeline.landing || age > timeline.boarding;
  const route = traveling ? event.approach : event.walk;
  const progress = traveling
    ? age < timeline.landing ? age / timeline.landing : 1 - (age - timeline.boarding) / (timeline.departure - timeline.boarding)
    : age < timeline.confrontation ? (age - timeline.landing) / (timeline.confrontation - timeline.landing)
      : age > timeline.resolution ? 1 - (age - timeline.resolution) / (timeline.boarding - timeline.resolution) : 1;
  const index = Math.round(Math.max(0, Math.min(1, progress)) * (route.length - 1));
  const [x, y] = route[index]!;
  const title = event.kind === 'ufo' ? 'Tanımlanamayan ziyaretçi'
    : event.outcome === 'repelled' ? 'Korsanlar püskürtüldü'
      : event.outcome === 'breached' ? 'Korsanlar geri çekiliyor' : 'Korsan baskını';
  return (
    <button type="button" data-testid="surprise-marker" className="btn surprise-marker"
      onClick={() => {
        const camera = getRenderer();
        const zoom = camera?.getCamera().zoom ?? 1;
        const minimum = window.matchMedia('(pointer: coarse)').matches ? 1.05 : 1.2;
        if (zoom < minimum) camera?.zoomBy(minimum / zoom);
        focusOn(x, y);
      }} aria-label={`${title}. Haritada göster.`}>
      <span>{title}</span>
      {event.kind === 'pirates' && !event.outcome && <small>{game.militia ?? 0} / {DEFENSE_THRESHOLD + 1} asker</small>}
    </button>
  );
}

const LIGHT_PRESETS: readonly { id: LightingPreset; label: string }[] = [
  { id: 'live', label: 'Canlı' },
  { id: 'golden', label: 'Altın Saat' },
  { id: 'noon', label: 'Öğle' },
  { id: 'night', label: 'Gece' },
];

export function GameScreen({ game }: { game: GameState }): ReactElement {
  const buildOpen = useApp((s) => s.buildOpen);
  const tool = useApp((s) => s.tool);
  const selected = useApp((s) => s.selectedBuildingId);
  const person = useApp((s) => s.person);
  const [drawer, setDrawer] = useState<'city' | 'radar' | null>(null);
  const [photoMode, setPhotoMode] = useState(false);
  const [lightingOverride, setLightingOverride] = useState<LightingPreset>('live');
  const [cinematicGlide, setCinematicGlide] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [savedPhoto, setSavedPhoto] = useState(false);
  const photoModeRef = useRef(photoMode);
  useEffect(() => { photoModeRef.current = photoMode; }, [photoMode]);

  const inspecting = Boolean(selected || person);
  const closeDrawer = () => {
    setDrawer(null);
    const state = useApp.getState();
    state.select(null);
    state.selectPerson(null);
  };
  const exitPhotoMode = () => {
    setPhotoMode(false);
    setLightingOverride('live');
    setCinematicGlide(false);
    setSavedPhoto(false);
  };
  const togglePhotoMode = () => {
    if (photoModeRef.current) {
      exitPhotoMode();
    } else {
      playSfx('click');
      useApp.getState().toggleBuild(false);
      closeDrawer();
      setPhotoMode(true);
    }
  };
  useShortcuts(photoModeRef, togglePhotoMode, exitPhotoMode);

  const cal = calendar(game.tick);
  const effectiveHour = resolveEffectiveHour(clockHour(game.tick), photoMode ? lightingOverride : 'live');
  const night = nightFactor(effectiveHour);
  const weather = weatherFor(game.seed, cal.day, cal.season);
  const atmo = atmosphereFor(effectiveHour, weather, night);
  const leftOpen = !photoMode && (buildOpen || (drawer === 'city' && !inspecting));
  const rightOpen = !photoMode && !buildOpen && (drawer === 'radar' || inspecting);
  const mobileDrawerActive = leftOpen || rightOpen;

  const capturePhoto = async (): Promise<void> => {
    const renderer = getRenderer();
    if (!renderer?.captureSnapshot) return;
    playSfx('photo');
    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 240);
    const dataUrl = await renderer.captureSnapshot();
    if (!dataUrl) return;
    const citySlug = (homeProvince(game).name || 'vadi')
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '') || 'vadi';
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${citySlug}-yil-${cal.year}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setSavedPhoto(true);
    window.setTimeout(() => setSavedPhoto(false), 1800);
  };

  return (
    <main
      className={`game-screen season-${cal.season} tool-${tool.kind}${buildOpen ? ' build-catalog-open' : ''}${mobileDrawerActive ? ' mobile-drawer-active' : ''}${photoMode ? ' photo-mode-active' : ''}`}
      style={
        {
          '--sky-night': night,
          '--sky-warm': atmo.warmth,
          '--sky-stars': atmo.starAlpha,
        } as CSSProperties
      }
    >
      <ValleyCanvas
        photoMode={photoMode}
        onTogglePhotoMode={togglePhotoMode}
        lightingOverride={photoMode ? lightingOverride : 'live'}
        cinematicGlide={photoMode && cinematicGlide}
      />
      <TopHud game={game} />
      <SurpriseMarker game={game} />
      <div className="mobile-drawer-tabs" aria-label="Şehir görünümü">
        <button className={`btn${!buildOpen && drawer === 'city' ? ' active' : ''}`} type="button" aria-expanded={!buildOpen && drawer === 'city'} onClick={() => { closeDrawer(); setDrawer(drawer === 'city' ? null : 'city'); }}>Şehir</button>
        <button className={`btn${!buildOpen && drawer === 'radar' ? ' active' : ''}`} type="button" aria-expanded={!buildOpen && drawer === 'radar'} onClick={() => { closeDrawer(); setDrawer(drawer === 'radar' ? null : 'radar'); }}>Radar</button>
      </div>
      {mobileDrawerActive && (
        <button
          type="button"
          className="mobile-sheet-backdrop"
          aria-label="Paneli kapat"
          onClick={() => { useApp.getState().toggleBuild(false); closeDrawer(); }}
        />
      )}
      <div className={`left-column${leftOpen ? ' drawer-open' : ''}`}>
        <div className="mobile-sheet-bar">
          <span className="mobile-sheet-handle" aria-hidden="true" />
          <button className="btn mobile-drawer-close" type="button" onClick={() => { useApp.getState().toggleBuild(false); closeDrawer(); }}>Kapat</button>
        </div>
        {buildOpen ? <BuildCatalog game={game} /> : <>
          <CityNews game={game} />
          <QuestTracker game={game} />
        </>}
      </div>
      <div className={`right-column${rightOpen ? ' drawer-open' : ''}${inspecting && drawer !== 'radar' ? ' inspecting' : ''}`}>
        <div className="mobile-sheet-bar">
          <span className="mobile-sheet-handle" aria-hidden="true" />
          <button className="btn mobile-drawer-close" type="button" onClick={closeDrawer}>Kapat</button>
        </div>
        <PersonCard game={game} />
        <Inspector game={game} />
        <AlertsList game={game} />
        <RadarMinimap game={game} />
      </div>
      <InfoStrip game={game} />
      <Toolbar game={game} />
      <Toasts />
      <PerfOverlay />
      <PanelHost game={game} />
      <IntroDialog game={game} />
      <ChapterDialog game={game} />
      <ConfirmDialog />
      {photoMode && (
        <div className="photo-mode-bar" role="toolbar" aria-label="Fotoğraf ve sinematik vitrin kontrolleri">
          <div className="photo-mode-lights" role="group" aria-label="Işık önizlemesi">
            {LIGHT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`photo-seg-btn${lightingOverride === preset.id ? ' active' : ''}`}
                aria-pressed={lightingOverride === preset.id}
                onClick={() => {
                  playSfx('click');
                  setLightingOverride(preset.id);
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div className="photo-mode-actions">
            <button
              type="button"
              className={`btn photo-glide-btn${cinematicGlide ? ' active' : ''}`}
              aria-pressed={cinematicGlide}
              onClick={() => {
                playSfx('click');
                setCinematicGlide((g) => !g);
              }}
            >
              {cinematicGlide ? 'Gezinti Açık' : 'Gezinti'}
            </button>
            <button
              type="button"
              className="btn primary photo-snap-btn"
              onClick={() => void capturePhoto()}
            >
              {savedPhoto ? 'Kaydedildi ✓' : 'Fotoğraf Çek'}
            </button>
            <button
              type="button"
              className="btn photo-exit-btn"
              onClick={exitPhotoMode}
            >
              Çık
            </button>
          </div>
        </div>
      )}
      {shutterFlash && <div className="photo-shutter-flash" aria-hidden="true" />}
      {game.speed === 0 && !photoMode && (
        <div className="paused-banner" data-testid="paused">
          ❚❚
        </div>
      )}
    </main>
  );
}
