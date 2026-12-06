import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Image as NativeImage, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import { API_URL, getAgent, getAgents, getMeta, getObject, getObjectCatalog, getStatus } from './src/api';
import WorldMap, { type FocusRequest, type ZoomRequest } from './src/WorldMap';
import { OBJECT_IMAGE_SOURCES } from './src/objectImages';
import type { Agent, Layer, ObjectCatalog, WorldMeta, WorldObject, WorldObjectDetail } from './src/types';

const LAYERS: { id: Layer; title: string }[] = [
  { id: 'height', title: 'Elevation' },
  { id: 'groundType', title: 'Ground' },
  { id: 'waterDepth', title: 'Water depth' },
];

function Button({ title, onPress, active = false }: { title: string; onPress: () => void; active?: boolean }) {
  return <Pressable onPress={onPress} style={({ pressed }) => [styles.button, active && styles.buttonActive, pressed && { opacity: 0.7 }]}>
    <Text style={styles.buttonText}>{title}</Text>
  </Pressable>;
}

function Sheet({ visible, title, onClose, children, tall = false }: {
  visible: boolean; title: string; onClose: () => void; children: React.ReactNode; tall?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(25, insets.bottom + 12) }, tall && { height: '76%' }]}>
        <View style={styles.sheetHeader}><Text numberOfLines={1} style={styles.sheetTitle}>{title}</Text><Button title="Close" onPress={onClose} /></View>
        {children}
      </View>
    </View>
  </Modal>;
}

function Need({ title, value }: { title: string; value?: number }) {
  if (value == null) return null;
  const percent = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return <View style={styles.needRow}>
    <Text style={styles.needName}>{title}</Text>
    <View style={styles.needTrack}><View style={[styles.needFill, { width: `${percent}%`, backgroundColor: percent > 70 ? '#ed796c' : percent > 40 ? '#f5bd6a' : '#76d1a0' }]} /></View>
    <Text style={styles.needValue}>{percent}%</Text>
  </View>;
}

function readable(value: string | null | undefined): string {
  return value ? value.replaceAll('_', ' ') : '—';
}

function leadingNeed(agent: Agent): string {
  const known: [string, number][] = [];
  if (agent.hunger != null) known.push(['Hunger', agent.hunger]);
  if (agent.thirst != null) known.push(['Thirst', agent.thirst]);
  if (agent.tiredness != null) known.push(['Tiredness', agent.tiredness]);
  if (!known.length) return readable(agent.state);
  const [name, value] = known.reduce((largest, item) => item[1] > largest[1] ? item : largest);
  return `${name} ${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
}

export default function App() {
  const [meta, setMeta] = useState<WorldMeta | null>(null);
  const [objectCatalog, setObjectCatalog] = useState<ObjectCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(true);
  const initialFocusLoaded = useRef(false);
  const [status, setStatus] = useState<{ tickCount: number; agentCount: number;
    clock?: { day: number; hour: number; minute: number };
    light?: { phase: 'day' | 'night'; level: number };
    season?: { year: number; season: string; dayOfSeason: number };
    weather?: string;
    temperatureC?: number } | null>(null);
  const [layer, setLayer] = useState<Layer>('height');
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const [zoomRequest, setZoomRequest] = useState<ZoomRequest | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const [selectedObject, setSelectedObject] = useState<WorldObject | null>(null);
  const [objectDetail, setObjectDetail] = useState<WorldObjectDetail | null>(null);
  const [objectError, setObjectError] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'now' | 'needs' | 'more'>('now');
  const [follow, setFollow] = useState(false);
  const [finderOpen, setFinderOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [search, setSearch] = useState('');
  const [finderError, setFinderError] = useState<string | null>(null);
  const [finderLoading, setFinderLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => sub.remove();
  }, []);

  const loadWorld = useCallback(() => {
    setError(null);
    getMeta().then(setMeta).catch((reason) => setError(String(reason)));
  }, []);
  useEffect(() => { loadWorld(); }, [loadWorld]);
  useEffect(() => {
    let cancelled = false;
    getObjectCatalog().then((catalog) => { if (!cancelled) setObjectCatalog(catalog); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!meta || !active || initialFocusLoaded.current) return;
    let cancelled = false;
    getAgents().then((list) => {
      if (!cancelled) {
        initialFocusLoaded.current = true;
        if (list.length) setFocus((current) => current ?? { x: list[0].x, y: list[0].y, key: Date.now() });
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [meta, active]);

  useEffect(() => {
    if (!meta || !active) return;
    let cancelled = false;
    const poll = () => getStatus().then((value) => { if (!cancelled) setStatus(value); }).catch(() => {});
    void poll();
    const timer = setInterval(poll, Math.max(2500, Math.min(5000, meta.simulation.tickMs / 2)));
    return () => { cancelled = true; clearInterval(timer); };
  }, [meta, active]);

  useEffect(() => {
    if (!selectedId || !active) return;
    let cancelled = false;
    const poll = () => getAgent(selectedId).then((agent) => {
      if (cancelled) return;
      setSelectedAgent(agent);
      if (agent.dead) { setFollow(false); setNotice(`Agent ${selectedId} has died.`); }
    }).catch((reason) => {
      if (!cancelled && String(reason).includes('404')) {
        setFollow(false); setSelectedAgent(null);
        setNotice(`Agent ${selectedId} is no longer available.`);
      }
    });
    void poll();
    const timer = setInterval(poll, Math.max(1000, Math.min(3000, meta?.simulation.tickMs ?? 3000)));
    return () => { cancelled = true; clearInterval(timer); };
  }, [selectedId, active, meta?.simulation.tickMs]);

  const objectRefreshTick = selectedObject?.type === 'food' ? status?.tickCount : undefined;
  useEffect(() => {
    if (!selectedObject || !active) return;
    let cancelled = false;
    getObject(selectedObject.id).then((detail) => {
      if (!cancelled) { setObjectDetail(detail); setObjectError(null); }
    }).catch((reason) => {
      if (!cancelled) setObjectError(String(reason).includes('404') ? 'This object is no longer available.' : 'Live object status is unavailable.');
    });
    return () => { cancelled = true; };
  }, [selectedObject?.id, objectRefreshTick, active]);

  useEffect(() => { setDetailTab('now'); }, [selectedId, selectedObject?.id]);

  const refreshAgents = useCallback(() => {
    setFinderLoading(true); setFinderError(null);
    getAgents().then(setAgents).catch((reason) => setFinderError(String(reason))).finally(() => setFinderLoading(false));
  }, []);
  useEffect(() => { if (finderOpen) refreshAgents(); }, [finderOpen, refreshAgents]);

  const filtered = useMemo(() => {
    const query = search.toLowerCase().trim();
    return query ? agents.filter((agent) => agent.id.toLowerCase().includes(query) || agent.state.toLowerCase().includes(query)) : agents;
  }, [agents, search]);

  const selectAgent = useCallback((agent: Agent) => {
    setSelectedId(agent.id); setSelectedAgent(agent); setSelectedObject(null); setObjectDetail(null); setFollow(false);
    setFocus({ x: agent.x, y: agent.y, key: Date.now() });
    setFinderOpen(false); setDetailsOpen(true); setNotice(null);
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedId(null); setSelectedAgent(null); setSelectedObject(null); setObjectDetail(null);
    setObjectError(null); setFollow(false); setDetailsOpen(false); setNotice(null);
  }, []);

  const jumpToSelection = useCallback(async () => {
    if (selectedId) {
      try {
        const fresh = await getAgent(selectedId);
        setSelectedAgent(fresh);
        if (fresh.dead) { setFollow(false); setNotice(`Agent ${selectedId} has died. Showing its last position.`); }
        setFocus({ x: fresh.x, y: fresh.y, key: Date.now() });
      } catch {
        setFollow(false);
        setNotice(`Agent ${selectedId} is no longer available.`);
      }
    } else if (selectedObject) {
      setFocus({ x: selectedObject.x, y: selectedObject.y, key: Date.now() });
    }
  }, [selectedId, selectedObject]);

  const selectedDefinition = objectCatalog?.definitions.find((definition) => definition.id === (selectedObject?.definitionId ?? selectedObject?.type));
  const objectName = selectedDefinition?.name ?? (selectedObject ? readable(selectedObject.type) : 'Object');
  const objectImage = OBJECT_IMAGE_SOURCES[selectedDefinition?.sprite ?? selectedObject?.type ?? ''];

  return <GestureHandlerRootView style={{ flex: 1 }}><SafeAreaProvider><SafeAreaView style={styles.root} edges={['top', 'bottom']}>
    <StatusBar style="light" />
    <View style={styles.header}>
      <View><Text style={styles.eyebrow}>FLATWORLD / LIVE</Text><Text style={styles.title}>World Simulator</Text>
        {status?.season && <Text style={styles.season}>{readable(status.season.season)} · Year {status.season.year}</Text>}
        {status?.temperatureC != null && <Text style={styles.statusTemperature}>Equator {status.temperatureC.toFixed(1)}°C</Text>}
      </View>
      <Text style={styles.status}>{status ? `${status.clock
        ? `Day ${status.clock.day}, ${String(status.clock.hour).padStart(2, '0')}:${String(status.clock.minute).padStart(2, '0')}${status.light ? ` ${status.light.phase}` : ''} · `
        : ''}${status.agentCount} alive · Tick ${status.tickCount.toLocaleString()}${status.weather ? ` · ${readable(status.weather)}` : ''}` : 'Connecting…'}</Text>
    </View>

    <View style={styles.map}>
      {meta ? <WorldMap meta={meta} layer={layer} focus={focus} zoomRequest={zoomRequest}
        lightLevel={status?.light?.level ?? 1}
        temperatureC={status?.temperatureC}
        selectedAgentId={selectedAgent && !selectedAgent.dead ? selectedId : null} selectedAgent={selectedAgent} selectedObject={selectedObject} objectCatalog={objectCatalog} following={follow} active={active} onAgentPress={selectAgent}
        onObjectPress={(object) => {
          setSelectedObject(object);
          if (object) {
            setSelectedId(null); setSelectedAgent(null); setObjectDetail(null); setObjectError(null);
            setFollow(false); setDetailsOpen(true); setNotice(null);
          }
        }}
        onManualMove={() => setFollow(false)} />
        : <View style={styles.center}>{error
          ? <><Text style={styles.errorTitle}>World unavailable</Text><Text style={styles.errorText}>{error}</Text><Text style={styles.muted}>{API_URL}</Text><Button title="Retry" onPress={loadWorld} /></>
          : <><ActivityIndicator color="#f5bd6a" /><Text style={styles.muted}>Loading the world…</Text></>}
        </View>}
      {meta && <>
        <View style={styles.topActions}>
          <Button title="Find agent" onPress={() => setFinderOpen(true)} />
          <Button title="Layers" onPress={() => setLayersOpen(true)} />
        </View>
        <View style={styles.zoomActions}>
          <Button title="+" onPress={() => setZoomRequest({ factor: 1.4, key: Date.now() })} />
          <Button title="−" onPress={() => setZoomRequest({ factor: 1 / 1.4, key: Date.now() })} />
        </View>
        {(selectedId || selectedObject) && <View style={styles.selectionCard}>
          <Pressable accessibilityRole="button" accessibilityLabel="Open selected item details" style={styles.selectionSummary} onPress={() => setDetailsOpen(true)}>
            {selectedObject && (objectImage
              ? <NativeImage source={objectImage} style={styles.selectionImage} resizeMode="contain" />
              : <View style={[styles.selectionSwatch, { backgroundColor: selectedDefinition?.color ?? '#8aabb8' }]} />)}
            <View style={styles.selectionWords}>
              <Text numberOfLines={1} style={styles.selectionTitle}>{selectedId ? `Agent ${selectedId}` : objectName}  ›</Text>
              <Text numberOfLines={1} style={styles.selectionSubtitle}>{selectedId
                ? selectedAgent ? `${selectedAgent.dead ? 'Deceased' : readable(selectedAgent.currentAction ?? selectedAgent.state)} · ${leadingNeed(selectedAgent)}` : 'Details unavailable'
                : `${readable(selectedDefinition?.category ?? selectedObject?.type)} · ${selectedObject?.x}, ${selectedObject?.y}`}</Text>
            </View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Jump to selected item" onPress={() => void jumpToSelection()} style={styles.selectionAction}><Text style={styles.selectionActionText}>Locate</Text></Pressable>
          {selectedId && selectedAgent && !selectedAgent.dead && <Pressable accessibilityRole="button" accessibilityLabel={follow ? 'Stop following agent' : 'Follow agent'} accessibilityState={{ selected: follow }} onPress={() => setFollow((value) => !value)} style={[styles.selectionAction, follow && styles.selectionActionActive]}><Text style={styles.selectionActionText}>{follow ? 'Follow ✓' : 'Follow'}</Text></Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel="Clear selection" onPress={clearSelection} style={styles.selectionClose}><Text style={styles.selectionCloseText}>×</Text></Pressable>
        </View>}
      </>}
    </View>
    {((!selectedId && !selectedObject) || !!notice) && <View style={styles.footer}>{!selectedId && !selectedObject && <Text style={styles.muted}>Drag to move · Pinch to zoom · Tap an agent</Text>}{notice && <Text style={styles.notice}>{notice}</Text>}</View>}

    <Sheet visible={finderOpen} title="Find a living agent" onClose={() => setFinderOpen(false)} tall>
      <TextInput style={styles.search} value={search} onChangeText={setSearch} placeholder="Search ID or state" placeholderTextColor="#81939f" autoCorrect={false} />
      <View style={styles.listHeader}><Text style={styles.muted}>{filtered.length} agents</Text><Button title="Refresh" onPress={refreshAgents} /></View>
      {finderLoading && <ActivityIndicator color="#f5bd6a" />}
      {finderError && <Text style={styles.errorText}>{finderError}</Text>}
      <FlatList data={filtered} keyExtractor={(agent) => agent.id} keyboardShouldPersistTaps="handled"
        ListEmptyComponent={!finderLoading ? <Text style={styles.muted}>No living agents found.</Text> : undefined}
        renderItem={({ item }) => <Pressable style={styles.row} onPress={() => selectAgent(item)}>
          <View><Text style={styles.rowTitle}>Agent {item.id}</Text><Text style={styles.rowSub}>{item.state} · {Math.round(item.x)}, {Math.round(item.y)}</Text></View>
          <Text style={styles.arrow}>›</Text>
        </Pressable>} />
    </Sheet>

    <Sheet visible={layersOpen} title="Map layers" onClose={() => setLayersOpen(false)}>
      {LAYERS.map((item) => <Pressable key={item.id} style={[styles.row, layer === item.id && styles.activeRow]}
        onPress={() => { setLayer(item.id); setLayersOpen(false); }}>
        <Text style={styles.rowTitle}>{item.title}</Text><Text style={styles.arrow}>{layer === item.id ? '✓' : '›'}</Text>
      </Pressable>)}
    </Sheet>

    <Sheet visible={detailsOpen} title={selectedId ? `Agent ${selectedId}` : selectedObject ? objectName : 'Details'} onClose={() => setDetailsOpen(false)} tall>
      {selectedAgent ? <>
        <View style={styles.detailTabs}>
          {(['now', 'needs', 'more'] as const).map((tab) => <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: detailTab === tab }} onPress={() => setDetailTab(tab)} style={[styles.detailTab, detailTab === tab && styles.detailTabActive]}><Text style={styles.detailTabText}>{tab === 'now' ? 'Now' : tab === 'needs' ? 'Needs' : 'More'}</Text></Pressable>)}
        </View>
        <ScrollView style={styles.detailScroll} contentContainerStyle={styles.detail}>
          {detailTab === 'now' ? <>
            <Text style={styles.detailState}>{selectedAgent.dead ? 'Deceased' : readable(selectedAgent.state)}</Text>
            <Text style={styles.detailLine}>Action  {readable(selectedAgent.currentAction)}</Text>
            <Text style={styles.detailLine}>Carrying  {selectedAgent.inventory ? selectedAgent.inventory[0] ? 'Fruit' : 'Nothing' : 'Loading…'}</Text>
            <Text style={styles.detailLine}>Behavior  {readable(selectedAgent.behavior?.id)}</Text>
            {selectedAgent.traits?.circadianType && <Text style={styles.detailLine}>Sleep rhythm  {readable(String(selectedAgent.traits.circadianType))}</Text>}
            {selectedAgent.effectiveVisionRange != null && <Text style={styles.detailLine}>Current vision  {selectedAgent.effectiveVisionRange} cells</Text>}
            {selectedAgent.temperatureC != null && <Text style={styles.detailLine}>Local air  {selectedAgent.temperatureC.toFixed(1)}°C</Text>}
            {selectedAgent.airHumidityPct != null && <Text style={styles.detailLine}>Air humidity  {selectedAgent.airHumidityPct}%</Text>}
            {selectedAgent.soilMoisturePct != null && <Text style={styles.detailLine}>Soil moisture  {selectedAgent.soilMoisturePct}%</Text>}
            <Text style={styles.detailLine}>Goal  {selectedAgent.currentGoal ? `${readable(selectedAgent.currentGoal.type)} · ${selectedAgent.currentGoal.targetX}, ${selectedAgent.currentGoal.targetY}` : 'None'}</Text>
            <Text style={styles.detailLine}>Route  {selectedAgent.pathRemaining ?? selectedAgent.path?.length ?? 0} cells remaining</Text>
            <Text style={styles.detailLine}>Position  {Math.round(selectedAgent.x)}, {Math.round(selectedAgent.y)}</Text>
            <View style={styles.detailActions}>
              <Button title="Locate on map" onPress={() => { void jumpToSelection(); setDetailsOpen(false); }} />
              {!selectedAgent.dead && <Button title={follow ? 'Following ✓' : 'Follow agent'} active={follow} onPress={() => { setFollow((value) => !value); setDetailsOpen(false); }} />}
            </View>
          </> : detailTab === 'needs' ? <>
            <Text style={styles.detailHint}>Higher percentages mean a more urgent need.</Text>
            <Need title="Hunger" value={selectedAgent.hunger} />
            <Need title="Thirst" value={selectedAgent.thirst} />
            <Need title="Tiredness" value={selectedAgent.tiredness} />
          </> : <>
            <Text style={styles.detailSectionTitle}>Identity</Text>
            <Text style={styles.detailLine}>ID  {selectedAgent.id}</Text>
            {selectedAgent.species && <Text style={styles.detailLine}>Species  {selectedAgent.species}</Text>}
            {selectedAgent.lifeStage && <Text style={styles.detailLine}>Life stage  {readable(selectedAgent.lifeStage)}</Text>}
            {!!selectedAgent.parentIds?.length && <Text style={styles.detailLine}>Parents  {selectedAgent.parentIds.join(' + ')}</Text>}
            {selectedAgent.age != null && <Text style={styles.detailLine}>Age  {selectedAgent.ageDays ?? selectedAgent.age} simulated days</Text>}
            {selectedAgent.lifespanDays != null && <>
              <Text style={styles.detailLine}>Lifespan potential  {selectedAgent.lifespanDays} days</Text>
            </>}
            {selectedAgent.sex && <Text style={styles.detailLine}>Sex  {selectedAgent.sex}</Text>}
            <Text style={styles.detailSectionTitle}>Traits</Text>
            {Object.entries(selectedAgent.traits ?? {}).length
              ? Object.entries(selectedAgent.traits ?? {}).map(([key, value]) => <Text key={key} style={styles.detailLine}>{readable(key)}  {String(value)}</Text>)
              : <Text style={styles.detailHint}>Loading traits…</Text>}
            <Text style={styles.detailSectionTitle}>Memory and inventory</Text>
            <Text style={styles.detailLine}>Memories  {selectedAgent.memory?.length ?? 'Loading…'}</Text>
            {selectedAgent.memory?.slice(0, 8).map((entry, index) => <Text key={index} style={styles.detailLine}>• {readable(entry.kind ?? entry.type)}{entry.x != null && entry.y != null ? ` · ${entry.x}, ${entry.y}` : ''}{entry.confidence != null ? ` · ${Math.round(entry.confidence * 100)}% confidence` : ''}</Text>)}
            <Text style={styles.detailLine}>Inventory items  {selectedAgent.inventory?.length ?? 'Loading…'}</Text>
            {selectedAgent.inventory?.[0] && <Text style={styles.detailLine}>Fruit source  {selectedAgent.inventory[0].sourceId}</Text>}
          </>}
        </ScrollView>
      </> : selectedId ? <View style={styles.detail}><Text style={styles.detailHint}>Agent {selectedId} is no longer available. Choose another living agent from Find agent.</Text></View>
        : selectedObject ? <ScrollView style={styles.detailScroll} contentContainerStyle={styles.detail}>
        <View style={styles.objectHeading}>
          {objectImage ? <NativeImage source={objectImage} style={styles.objectImage} resizeMode="contain" />
            : <View style={[styles.objectSwatch, { backgroundColor: selectedDefinition?.color ?? '#8aabb8' }]} />}
          <View style={styles.objectHeadingWords}><Text style={styles.detailState}>{objectName}</Text><Text style={styles.detailHint}>{readable(selectedDefinition?.category ?? selectedObject.type)} · {readable(selectedObject.type)}</Text></View>
        </View>
        {selectedObject.type === 'food' && <>
          <Text style={styles.detailSectionTitle}>Food availability</Text>
          {objectDetail?.id === selectedObject.id && objectDetail.food
            ? <Text style={styles.detailLine}>{objectDetail.food.depleted
              ? `Depleted · regrows in ${objectDetail.food.ticksUntilRegrow} ticks`
              : `${objectDetail.food.stock} of ${objectDetail.food.capacity} servings available${objectDetail.food.ticksUntilExpiry != null ? ` · rots in ${objectDetail.food.ticksUntilExpiry} ticks` : ''}`}</Text>
            : <Text style={styles.detailHint}>{objectError ?? (objectDetail?.id === selectedObject.id ? 'Live food stock is not available on this server yet.' : 'Loading live food stock…')}</Text>}
        </>}
        {objectError && selectedObject.type !== 'food' && <Text style={styles.detailHint}>{objectError}</Text>}
        <Text style={styles.detailSectionTitle}>Location and habitat</Text>
        <Text style={styles.detailLine}>Position  {selectedObject.x}, {selectedObject.y}</Text>
        <Text style={styles.detailLine}>Preferred ground  {selectedDefinition?.spawn?.preferredGroundTypes?.map(readable).join(', ') ?? 'Any suitable ground'}</Text>
        <Text style={styles.detailLine}>Spawn pattern  {readable(selectedDefinition?.spawn?.strategy)}</Text>
        <Text style={styles.detailSectionTitle}>Record</Text>
        <Text style={styles.detailLine}>Object ID  {selectedObject.id}</Text>
        <Text style={styles.detailLine}>Definition  {selectedDefinition?.id ?? selectedObject.definitionId ?? selectedObject.type}</Text>
        <View style={styles.detailActions}><Button title="Locate on map" onPress={() => { void jumpToSelection(); setDetailsOpen(false); }} /></View>
      </ScrollView> : <Text style={styles.muted}>Select an agent or object on the map.</Text>}
    </Sheet>
  </SafeAreaView></SafeAreaProvider></GestureHandlerRootView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0c1520' },
  header: { minHeight: 72, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#101b25' },
  eyebrow: { color: '#e8ad5c', fontSize: 10, fontWeight: '700', letterSpacing: 2 },
  title: { color: '#f3f6f7', fontSize: 19, fontWeight: '700', marginTop: 3 },
  season: { color: '#b8d5bc', fontSize: 11, marginTop: 2, textTransform: 'capitalize' },
  statusTemperature: { color: '#b9cad2', fontSize: 11, marginTop: 2 },
  status: { color: '#b9cad2', fontSize: 11, maxWidth: '48%' },
  map: { flex: 1, minHeight: 200, position: 'relative' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, paddingHorizontal: 25 },
  topActions: { position: 'absolute', left: 12, top: 12, flexDirection: 'row', gap: 7 },
  zoomActions: { position: 'absolute', right: 12, top: 12, gap: 7 },
  selectionCard: { position: 'absolute', left: 12, right: 12, bottom: 12, minHeight: 64, padding: 7, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#142631f5', borderColor: '#e8ad5c', borderWidth: 1, borderRadius: 13 },
  selectionSummary: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 7 },
  selectionImage: { width: 36, height: 36 },
  selectionSwatch: { width: 28, height: 28, borderRadius: 6 },
  selectionWords: { flex: 1, minWidth: 0 },
  selectionTitle: { color: '#fff4d6', fontSize: 13, fontWeight: '700' },
  selectionSubtitle: { color: '#b8cbd4', fontSize: 11, marginTop: 3 },
  selectionAction: { minWidth: 48, minHeight: 44, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: '#284553' },
  selectionActionActive: { backgroundColor: '#68502c' },
  selectionActionText: { color: '#f5e7c7', fontSize: 11, fontWeight: '700' },
  selectionClose: { width: 35, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  selectionCloseText: { color: '#e5edf0', fontSize: 24 },
  button: { minHeight: 40, paddingHorizontal: 12, paddingVertical: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1b2d39ee', borderColor: '#4a6776', borderWidth: 1, borderRadius: 9 },
  buttonActive: { borderColor: '#e8ad5c', backgroundColor: '#57432d' },
  buttonText: { color: '#f2f6f7', fontSize: 12, fontWeight: '700' },
  footer: { paddingHorizontal: 15, paddingVertical: 8, backgroundColor: '#101b25' },
  muted: { color: '#9aadb8', fontSize: 11 },
  notice: { color: '#f5bd6a', fontSize: 11, marginTop: 4 },
  errorTitle: { color: '#f8dddd', fontWeight: '700', fontSize: 19 },
  errorText: { color: '#ffb2aa', fontSize: 12, marginVertical: 7 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' },
  sheet: { maxHeight: '82%', padding: 18, paddingBottom: 25, backgroundColor: '#142631', borderTopLeftRadius: 22, borderTopRightRadius: 22, borderColor: '#49616c', borderTopWidth: 1 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  sheetTitle: { color: '#f2f6f7', fontWeight: '700', fontSize: 18, flex: 1, marginRight: 10 },
  search: { height: 45, color: '#fff', backgroundColor: '#0d1b25', borderColor: '#506875', borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, fontSize: 15 },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 9 },
  row: { minHeight: 55, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomColor: '#314653', borderBottomWidth: 1, paddingVertical: 9, paddingHorizontal: 3 },
  activeRow: { backgroundColor: '#263d48', borderRadius: 8 },
  rowTitle: { color: '#f1f6f7', fontWeight: '700', fontSize: 14 },
  rowSub: { color: '#a1b5c0', fontSize: 12, marginTop: 3 },
  arrow: { color: '#f5bd6a', fontWeight: '700', fontSize: 20 },
  detail: { paddingBottom: 10 },
  detailScroll: { flexShrink: 1 },
  detailTabs: { flexDirection: 'row', gap: 6, marginBottom: 14 },
  detailTab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#263d48' },
  detailTabActive: { backgroundColor: '#73532c', borderColor: '#e8ad5c', borderWidth: 1 },
  detailTabText: { color: '#f3f6f7', fontSize: 13, fontWeight: '700' },
  detailState: { color: '#f5bd6a', fontSize: 15, fontWeight: '700', textTransform: 'capitalize', marginBottom: 12 },
  detailLine: { color: '#d7e2e7', fontSize: 13, marginBottom: 9 },
  detailHint: { color: '#a9bec7', fontSize: 12, lineHeight: 18, marginBottom: 10 },
  detailSectionTitle: { color: '#e8ad5c', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, marginTop: 13, marginBottom: 10 },
  detailActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 16 },
  objectHeading: { flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 4 },
  objectHeadingWords: { flex: 1 },
  objectImage: { width: 68, height: 68 },
  objectSwatch: { width: 54, height: 54, borderRadius: 10 },
  needRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 9 },
  needName: { color: '#beced6', width: 76, fontSize: 12 },
  needTrack: { flex: 1, height: 7, backgroundColor: '#30444f', borderRadius: 4, overflow: 'hidden' },
  needFill: { height: '100%' },
  needValue: { width: 36, textAlign: 'right', color: '#dce8ec', fontSize: 11 },
});
