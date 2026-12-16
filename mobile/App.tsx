import {MotionProvider, Pressable, ScreenTransition} from './src/components/Motion';
import appConfig from './app.json';
import { control, palette } from './src/theme';
import { useState, useEffect } from 'react';
import {
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,

  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import DateTimePicker from '@expo/ui/community/datetime-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initialWindowMetrics, SafeAreaProvider, SafeAreaView as InsetView } from 'react-native-safe-area-context';
import { BarcodeScanner } from './src/components/BarcodeScanner';
import {
  addGear,
  getRental,
  finishRental,
  ensureRental,
  getStats,
  lookupGear,
  previewReturn,
  returnSelectedItems,
  setAuthToken,
  verifyPin, getLocations, setShopId, type Locations,
  listPending, savePending, closePending, searchInventory,
} from './src/lib/api';
import type { GearItem, Mode, Rental, Stats, RentalItem, PendingRental } from './src/types';

type Screen = 'resort' | 'shop' | 'login' | 'home' | 'scanPass' | 'confirmPass' | 'openingRental' | 'scanGear' | 'confirmGear' | 'gearAdded' | 'rentalReview' | 'inventoryResult' | 'returnPass' | 'returnResult' | 'newRental' | 'pendingRentals' | 'inventorySearch';

function tomorrow() {
  const value = new Date();
  value.setHours(12, 0, 0, 0);
  value.setDate(value.getDate() + 1);
  return value;
}

function formatDate(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function App() {
  return <MotionProvider><RentalApp /></MotionProvider>;
}

function RentalApp() {
  const [screen, setScreen] = useState<Screen>('resort');
  const [locations, setLocations] = useState<Locations | null>(null);
  const [locationError, setLocationError] = useState('');
  const [resortId, setResortId] = useState('');
  const [shopName, setShopName] = useState('');
  async function loadLocations() {
    try {
      setLocationError('');
      const loaded = await getLocations();
      setLocations(loaded);

      const savedShopId = await AsyncStorage.getItem('selectedShopId');
      if (savedShopId) {
        const savedShop = loaded.shops.find((shop) => shop.id === savedShopId);
        if (savedShop) {
          setResortId(savedShop.resortId);
          setShopName(savedShop.name);
          setShopId(savedShop.id);
          setScreen('login');
          return;
        }
        await AsyncStorage.removeItem('selectedShopId');
      }
    } catch {
      setLocationError('Could not load locations. Check your connection and try again.');
    }
  }

  useEffect(() => {
    void loadLocations();
  }, []);
  const [pin, setPin] = useState('');
  const [mode, setMode] = useState<Mode>('checkout');
  const [passId, setPassId] = useState('');
  const [rental, setRental] = useState<Rental | null>(null);
  const [gear, setGear] = useState<GearItem[]>([]);
  const [inventoryItem, setInventoryItem] = useState<GearItem | null>(null);
  const [returnPassItems, setReturnPassItems] = useState<RentalItem[]>([]);
  const [selectedReturnIds, setSelectedReturnIds] = useState<string[]>([]);
  const [returnItem, setReturnItem] = useState<GearItem | null>(null);
  const [returnError, setReturnError] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [busy, setBusy] = useState(false);
  const [scanStatus, setScanStatus] = useState<string | null>(null);
  const [pendingPass, setPendingPass] = useState<string | null>(null);
  const [pendingGear, setPendingGear] = useState<string | null>(null);
  const [dueDate, setDueDate] = useState<Date>(() => tomorrow());

  async function refreshStats() {
    try {
      if (pin.trim()) setAuthToken(pin.trim());
      setStats(await getStats());
    } catch { }
  }

  async function login() {
    if (busy || !/^\d{4}$/.test(pin)) return;
    try {
      setBusy(true);
      await verifyPin(pin.trim());
      await refreshStats();
      setScreen('home');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      if (message.includes('Select your resort and shop before continuing.')) {
        setShopId('');
        setAuthToken('');
        setResortId('');
        setShopName('');
        setPin('');
        setStats(null);
        setScreen('resort');
        try {
          await AsyncStorage.removeItem('selectedShopId');
        } catch {
          // The current session can still recover if device storage is unavailable.
        }
        Alert.alert('Select your location', 'Please select your resort and shop again, then enter the shop PIN.');
        return;
      }
      Alert.alert('Could not sign in', message);
    } finally {
      setBusy(false);
    }
  }

  function start(newMode: Mode) {
    setScanStatus(null);
    setMode(newMode);
    setPassId('');
    setRental(null);
    setGear([]);
    setInventoryItem(null);
    setReturnPassItems([]);
    setReturnItem(null);
    setReturnError(null);
    setPendingPass(null);
    setPendingGear(null);
    setDueDate(tomorrow());
    setScreen(newMode === 'checkout' ? 'scanPass' : 'scanGear');
  }

  async function onPassScanned(code: string) {
    const cleaned = code.trim();
    setPendingPass(cleaned);
    setScreen('confirmPass');
  }

  async function confirmPass() {
    if (!pendingPass) return;
    const cleaned = pendingPass;
    setPassId(cleaned);
    setPendingPass(null);
    setScreen('openingRental');

    try {
      if (pin.trim()) setAuthToken(pin.trim());
      const opened = await ensureRental(cleaned);

      if (!opened || !opened.id) {
        throw new Error('Rental API responded without a rental ID.');
      }

      setRental(opened);
      const details = await getRental(opened.id);
      setGear(details.items.filter(i => i.status === 'OUT').map(i => ({ barcode: i.gearId, type: i.gearType, size: i.size, status: i.status, dueDate: i.dueDate })));
      if (details.rental.dueDate) setDueDate(new Date(details.rental.dueDate + 'T12:00:00'));
      setScreen('scanGear');
      void refreshStats();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      Alert.alert('Could not open rental', message, [
        { text: 'Cancel', onPress: () => setScreen('home'), style: 'cancel' },
        { text: 'Try again', onPress: () => setScreen('scanPass') },
      ]);
    }
  }

  async function onGearScanned(code: string) {
    if (pin.trim()) setAuthToken(pin.trim());
    try {
      if (mode === 'checkout') {
        if (!rental || !passId) throw new Error('Scan a guest pass first.');
        setPendingGear(code.trim());
        setScreen('confirmGear');
        return;
      }

      if (mode === 'return') {
        setReturnError(null);
        const result = await previewReturn(code);
        if (result.kind === 'none') {
          setReturnError(result.message);
          setScreen('returnResult');
          return;
        }
        setPassId(result.passId);
        setReturnPassItems(result.items);
        setSelectedReturnIds([]);
        setScreen('returnPass');
        return;
      }

      const item = await lookupGear(code);
      setInventoryItem(item);
      setScreen('inventoryResult');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';

      if (mode === 'return') {
        setReturnError(message);
        setReturnItem(null);
        setScreen('returnResult');
        return;
      }

      Alert.alert('Scan failed', message);
      setScreen(mode === 'checkout' ? 'scanGear' : 'home');
    }
  }

  async function confirmGear() {
    if (!pendingGear || !rental || !passId || busy) return;
    setBusy(true);
    const code = pendingGear;

    try {
      if (pin.trim()) setAuthToken(pin.trim());
      await addGear(rental.id, passId, code);
      const item = await lookupGear(code);
      setGear((current) => current.some((g) => g.barcode === code) ? current : [...current, item]);
      setPendingGear(null);
      setScreen('gearAdded');
      await refreshStats();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      Alert.alert('Could not add equipment', message);
      setPendingGear(null);
      setScreen('scanGear');
    } finally { setBusy(false); }
  }

  async function finishOrder() {
    if (!rental || busy) return;
    setBusy(true);
    try {
      await finishRental(rental.id, formatDate(dueDate));
      setPendingGear(null);
      setPendingPass(null);
      await refreshStats();
      setScreen('home');
    } catch (error) {
      Alert.alert('Could not finish rental', error instanceof Error ? error.message : 'Unknown error');
    } finally { setBusy(false); }
  }

  async function returnSelected() {
    if (busy || !passId || !selectedReturnIds.length) return;
    try {
      setBusy(true);
      const result = await returnSelectedItems(passId, selectedReturnIds);
      // Keep the same reservation visible, including returned assignments.
      const detail = await previewReturn(passId);
      if (detail.kind !== 'none') {
        setReturnPassItems((current) => detail.items.filter(item => current.some(old => old.id === item.id)));
      }
      setSelectedReturnIds([]);
      await refreshStats();
      Alert.alert('Return complete', `${result.returned} item${result.returned === 1 ? '' : 's'} returned.`);
    } catch (error) {
      Alert.alert('Could not return items', error instanceof Error ? error.message : 'Unknown error');
    } finally { setBusy(false); }
  }

  return <ScreenTransition route={screen}>{renderScreen()}</ScreenTransition>;

  function renderScreen() {
    if (screen === 'newRental' || screen === 'pendingRentals') {
      return <PendingWorkflow initial={screen === 'newRental' ? 'new' : 'list'}
        defaultDue={stats?.nextDueDate || formatDate(tomorrow())}
        onChange={() => {void refreshStats();}} onBack={() => setScreen('home')}
        onPassCheckout={() => start('checkout')} />;
    }

    if (screen === 'inventorySearch') {
      return <InventorySearch onScan={() => start('inventory')} onBack={() => setScreen('home')} />;
    }

    if (screen === 'scanPass') {
      return (
        <BarcodeScanner
          title="Scan guest pass"
          onCancel={() => setScreen('home')}
          onScan={onPassScanned}
          singleShot
        />
      );
    }

    if (screen === 'confirmPass' && pendingPass) {
      return (
        <SafeAreaView style={styles.safe}>
          <View style={[styles.page, styles.centerPage]}>

            <Text style={styles.heading}>{pendingPass}</Text>
            <Text style={styles.subtitle}>Use this guest pass for the rental?</Text>

            <PrimaryButton label="Confirm pass" onPress={confirmPass} />
            <SecondaryButton label="Scan again" onPress={() => { setPendingPass(null); setScreen('scanPass'); }} />
            <SecondaryButton label="Cancel" onPress={() => { setPendingPass(null); setScreen('home'); }} />
          </View>
        </SafeAreaView>
      );
    }

    if (screen === 'openingRental') {
      return (
        <SafeAreaView style={styles.safe}>
          <View style={[styles.page, styles.centerPage]}>

            <Text style={styles.heading}>{passId}</Text>
            <Text style={styles.subtitle}>Opening rental…</Text>
            <Text style={styles.note}>Connecting to the rental system. If this fails, you’ll get an error instead of being left on the camera screen.</Text>
            <SecondaryButton label="Cancel" onPress={() => setScreen('home')} />
          </View>
        </SafeAreaView>
      );
    }

    if (screen === 'scanGear') {
      return (
        <BarcodeScanner
          title={mode === 'checkout' ? 'Scan rental equipment' : mode === 'return' ? 'Scan equipment or guest pass' : 'Scan equipment'}
          onCancel={() => setScreen('home')}
          onScan={onGearScanned}
          onSearch={mode === 'inventory' ? () => setScreen('inventorySearch') : undefined}
        />
      );
    }

    if (screen === 'confirmGear' && pendingGear) {
      return (
        <SafeAreaView style={styles.safe}>
          <View style={[styles.page, styles.centerPage]}>

            <Text style={styles.heading}>{pendingGear}</Text>
            <Text style={styles.subtitle}>Add this piece of equipment to pass {passId}?</Text>
            <PrimaryButton label={busy ? "Adding…" : "Add equipment"} disabled={busy} onPress={confirmGear} />
            <SecondaryButton label="Scan again" onPress={() => { setPendingGear(null); setScreen('scanGear'); }} />
          </View>
        </SafeAreaView>
      );
    }

    if (screen === 'gearAdded') {
      const lastItem = gear[gear.length - 1];

      return (
        <SafeAreaView style={styles.safe}>
          <View style={[styles.page, styles.centerPage]}>

            <Text style={styles.heading}>Item confirmed</Text>

            {lastItem ? (
              <View style={styles.card}>
                <Text style={styles.cardLabel}>Equipment</Text>
                <Text style={styles.cardValue}>{lastItem.barcode}</Text>
                <Text style={styles.muted}>
                  {[lastItem.type, lastItem.size].filter(Boolean).join(' • ') || 'Added to rental'}
                </Text>
              </View>
            ) : null}

            <PrimaryButton label="Scan another piece" onPress={() => setScreen('scanGear')} />
            <SecondaryButton label="Done" onPress={() => setScreen('rentalReview')} />
          </View>
        </SafeAreaView>
      );
    }

    if (screen === 'rentalReview') {
      return (
        <SafeAreaView style={styles.safe}>
          <ScrollView contentContainerStyle={styles.page}>

            <Text style={styles.heading}>Review order</Text>

            <Card label="Guest pass" value={passId || '—'} />
            <Card label="Rental ID" value={rental?.id || '—'} />
            <View style={styles.dueDateSection}>
              <Text style={styles.cardLabel}>Due date</Text>
              <RentalDatePicker value={formatDate(dueDate)} minimumDate={new Date()}
                onChange={value => setDueDate(new Date(value + 'T12:00:00'))} />

            </View>

            <Card label="Items scanned" value={String(gear.length)} />

            <Text style={styles.section}>Equipment</Text>

            {gear.length === 0 ? (
              <View style={styles.itemRow}>
                <Text style={styles.itemBarcode}>No equipment scanned</Text>
              </View>
            ) : (
              gear.map((item, index) => (
                <View key={`${item.barcode}-${index}`} style={styles.itemRow}>
                  <Text style={styles.itemBarcode}>{item.barcode}</Text>
                  <Text style={styles.muted}>
                    {[item.type, item.size, item.status].filter(Boolean).join(' • ') || 'Equipment'}
                  </Text>
                </View>
              ))
            )}

            <PrimaryButton
              label={busy ? 'Saving…' : 'Finish rental'}
              disabled={busy || gear.length === 0}
              onPress={finishOrder}
            />
            <SecondaryButton label="Add more equipment" onPress={() => setScreen('scanGear')} />
          </ScrollView>
        </SafeAreaView>
      );
    }

    if (screen === 'returnResult') {
      return (
        <SafeAreaView style={styles.safe}>
          <ScrollView contentContainerStyle={styles.page}>
            {returnError ? (
              <>

                <Text style={styles.heading}>Could not find rental</Text>
                <View style={styles.errorCard}>
                  <Text style={styles.errorText}>{returnError}</Text>
                </View>
                <PrimaryButton
                  label="Scan again"
                  onPress={() => {
                    setReturnError(null);
                    setReturnItem(null);
                    setScreen('scanGear');
                  }}
                />
                <SecondaryButton label="Home" onPress={() => setScreen('home')} />
              </>
            ) : (
              <>

                <Text style={styles.heading}>Equipment returned</Text>

                {returnItem ? (
                  <>
                    <Card label="Equipment" value={returnItem.barcode} />
                    {returnItem.type ? <Card label="Type" value={returnItem.type} /> : null}
                    {returnItem.size ? <Card label="Size" value={returnItem.size} /> : null}
                    {returnItem.passId ? <Card label="Guest pass" value={returnItem.passId} /> : null}
                    <Card label="Status" value="RETURNED" />
                  </>
                ) : null}

                <PrimaryButton
                  label="Scan another return"
                  onPress={() => {
                    setReturnItem(null);
                    setReturnError(null);
                    setScreen('scanGear');
                  }}
                />
                <SecondaryButton label="Done" onPress={() => setScreen('home')} />
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      );
    }

    if (screen === 'returnPass') {
      return (
        <SafeAreaView style={styles.safe}>
          <ScrollView contentContainerStyle={styles.page}>
            <Text style={styles.heading}>Return guest rental</Text>
            <Card label="Guest pass" value={passId} />
            <Text style={styles.section}>{returnPassItems.filter(item => item.status === 'OUT').length} items currently out</Text>
            <Text style={styles.note}>Select the equipment being returned.</Text>
            {returnPassItems.map((item) => {
              const returned = item.status === 'RETURNED';
              const selected = selectedReturnIds.includes(item.id);
              return (
                <Pressable key={item.id} accessibilityRole="checkbox" accessibilityState={{ checked: selected, disabled: returned || busy }} disabled={returned || busy}
                  onPress={() => setSelectedReturnIds(current => current.includes(item.id) ? current.filter(id => id !== item.id) : [...current, item.id])}
                  style={[styles.itemRow, selected && { borderColor: '#2563eb', borderWidth: 2 }, returned && { backgroundColor: '#e5e7eb', opacity: 0.6 }]}>
                  <Text style={styles.itemBarcode}>{returned ? 'Returned · ' : selected ? '☑ ' : '☐ '}{item.gearId}</Text>
                  <Text style={styles.muted}>{[item.gearType, item.size].filter(Boolean).join(' • ')}</Text>
                  {returned && <Text style={styles.note}>Returned{item.returnTime ? ` · ${new Date(item.returnTime).toLocaleString()}` : ''}</Text>}
                </Pressable>
              );
            })}
            {!busy && <SecondaryButton label="Select all outstanding" onPress={() => setSelectedReturnIds(returnPassItems.filter(item => item.status === 'OUT').map(item => item.id))} />}
            {!busy && selectedReturnIds.length > 0 && <SecondaryButton label="Clear selection" onPress={() => setSelectedReturnIds([])} />}
            <PrimaryButton label={busy ? 'Returning…' : `Return selected (${selectedReturnIds.length})`} onPress={returnSelected} disabled={busy || !selectedReturnIds.length} />
            <SecondaryButton label="Cancel" onPress={() => setScreen('home')} />
          </ScrollView>
        </SafeAreaView>
      );
    }

    if (screen === 'inventoryResult' && inventoryItem) {
      return (
        <SafeAreaView style={styles.safe}>
          <ScrollView contentContainerStyle={styles.page}>
            <Text style={styles.heading}>Inventory item</Text>
            <Card label="Barcode" value={inventoryItem.barcode} />
            <Card label="Type" value={inventoryItem.type ?? '—'} />
            <Card label="Size" value={inventoryItem.size ?? '—'} />
            <Card label="Status" value={inventoryItem.status ?? '—'} />
            {inventoryItem.passId && <Card label="Checked out to pass" value={inventoryItem.passId} />}
            {inventoryItem.dueDate && <Card label={inventoryItem.overdue ? 'Overdue since' : 'Due date'} value={inventoryItem.dueDate} />}
            {inventoryItem.acquisitionYear && <Card label="Acquisition year" value={String(inventoryItem.acquisitionYear)} />}
            <PrimaryButton label="Scan another" onPress={() => { setInventoryItem(null); setScreen('scanGear'); }} />
            <SecondaryButton label="Home" onPress={() => setScreen('home')} />
          </ScrollView>
        </SafeAreaView>
      );
    }

    if (screen === 'resort' || screen === 'shop') {
      return <SafeAreaView style={styles.safe}>
        <View style={styles.entryToolbar}><AppMenu /></View>
        <ScrollView contentContainerStyle={[styles.page, styles.entryPage]}>
        <Text accessibilityRole="header" style={[styles.heading, styles.centerText]}>{screen==='resort'?'Select a resort':'Select a shop'}</Text>
        {locationError ? <><Text style={styles.note}>{locationError}</Text><SecondaryButton label="Try again" onPress={loadLocations}/></> : !locations ? <Text>Loading locations…</Text> : null}
        {screen==='resort' ? locations?.resorts.map(r=><PrimaryButton key={r.id} label={r.name} onPress={()=>{setResortId(r.id);setScreen('shop');}}/>) : <>
          <Text style={[styles.subtitle, styles.centerText]}>{locations?.resorts.find(r=>r.id===resortId)?.name}</Text>
          {locations?.shops.filter(s=>s.resortId===resortId).map(s=><PrimaryButton key={s.id} label={s.name} onPress={()=>{setShopId(s.id);setShopName(s.name);void AsyncStorage.setItem('selectedShopId',s.id);setScreen('login');}}/>)}
          <SecondaryButton label="Back to resorts" onPress={()=>setScreen('resort')}/>
        </>}
      </ScrollView></SafeAreaView>;
    }
    if (screen === 'login') {
      return (
        <SafeAreaView style={styles.safe}>
          <View style={styles.entryToolbar}><AppMenu onChangeShop={changeShop} disabled={busy} /></View>
          <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView contentContainerStyle={[styles.page, styles.entryPage]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
              <View>
                  <Text accessibilityRole="header" style={[styles.logo, styles.centerText]}>Rental Inventory</Text>
                  <Text style={[styles.subtitle, styles.centerText]}>{shopName}</Text>
              </View>
              <Text style={[styles.subtitle, styles.centerText]}>Enter shop PIN</Text>
              <PinEntry value={pin} onChange={setPin} onSubmit={login} />
              <PrimaryButton label={busy ? 'Unlocking…' : 'Unlock'} onPress={login} disabled={busy || pin.length !== 4} />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      );
    }

    function lockApp() {
      setAuthToken('');
      setPin('');
      setStats(null);
      setRental(null);
      setGear([]);
      setPassId('');
      setReturnPassItems([]);
      setSelectedReturnIds([]);
      setReturnItem(null);
      setReturnError(null);
      setInventoryItem(null);
      setPendingPass(null);
      setPendingGear(null);
      setScanStatus(null);
      setScreen('login');
    }

    async function changeShop() {
      setShopId('');
      setAuthToken('');
      setResortId('');
      setShopName('');
      setPin('');
      setStats(null);
      setRental(null);
      setGear([]);
      setPassId('');
      setReturnPassItems([]);
      setSelectedReturnIds([]);
      setInventoryItem(null);
      setScreen('resort');
      try {
        await AsyncStorage.removeItem('selectedShopId');
      } catch {
        // Staff can select another shop even if device storage is unavailable.
      }
    }

    return (
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <RentalHome
          shopName={shopName}
          onChangeShop={changeShop}
          onLock={lockApp}
          onNew={() => setScreen('newRental')}
          onOpen={() => setScreen('pendingRentals')}
          onReturn={() => start('return')}
          onScan={() => start('inventory')}
        />
      </SafeAreaProvider>
    );
  }
}

function PinEntry({value, onChange, onSubmit}: {value:string; onChange:(pin:string)=>void; onSubmit:()=>void}) {
  const [focused, setFocused] = useState(false);
  const [cursor, setCursor] = useState(0);
  return <View style={{flexDirection:'row', gap:8, width:'100%', maxWidth:320, alignSelf:'center'}}>
    {[0,1,2,3].map(index => <View key={index} accessible={false} accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants" style={{flex:1, height:60, justifyContent:'center', alignItems:'center',
        borderRadius:control.radius, borderWidth:focused && index === cursor ? 3 : 1,
        borderColor:focused && index === cursor ? palette.focus : palette.border}}>
      <Text style={styles.subtitle}>{index < value.length ? '●' : ''}</Text>
    </View>)}
    <TextInput style={[StyleSheet.absoluteFill, {opacity:0.02, color:'transparent'}]} value={value}
      onChangeText={text => onChange(text.replace(/[^0-9]/g,''))} secureTextEntry maxLength={4}
      caretHidden keyboardType="number-pad" accessibilityLabel="Four-digit shop PIN" autoFocus
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      onSelectionChange={event => setCursor(Math.min(3,event.nativeEvent.selection.start))}
      onSubmitEditing={onSubmit}/>
  </View>;
}

type HomeIcon = 'new' | 'open' | 'return' | 'scan';

function RentalHome({shopName, onChangeShop, onLock, onNew, onOpen, onReturn, onScan}: {
  shopName: string;
  onChangeShop: () => void;
  onLock: () => void;
  onNew: () => void;
  onOpen: () => void;
  onReturn: () => void;
  onScan: () => void;
}) {
  const {width, height, fontScale} = useWindowDimensions();
  const stackTiles = width / Math.max(1, fontScale) < 360;
  const iconSize = Math.max(42, Math.min(68, Math.min(width,height) * 0.19));

  return <InsetView style={styles.safe}>
    <ScrollView style={styles.flex} contentContainerStyle={styles.homePage}>
      <View style={styles.homeHeader}>
        <View style={styles.homeIdentity}>
          <Text accessibilityRole="header" style={styles.homeTitle}>Rental Inventory</Text>
          <Text style={styles.homeShop}>{shopName}</Text>
        </View>
        <AppMenu onChangeShop={onChangeShop} onLock={onLock} />
      </View>
      <View style={styles.homeGrid}>
        <View style={[styles.homeRow, stackTiles && styles.homeRowStack]}>
          <HomeTile label="New Rental" icon="new" size={iconSize} onPress={onNew} />
          <HomeTile label="Open Rentals" icon="open" size={iconSize} onPress={onOpen} />
        </View>
        <View style={[styles.homeRow, stackTiles && styles.homeRowStack]}>
          <HomeTile label="Return Rental" icon="return" size={iconSize} onPress={onReturn} />
          <HomeTile label="Scan Gear" icon="scan" size={iconSize} onPress={onScan} />
        </View>
      </View>
    </ScrollView>
  </InsetView>;
}

function HomeTile({label, icon, size, onPress}: {
  label: string; icon: HomeIcon; size: number; onPress: () => void;
}) {
  const primary = icon === 'new';
  const color = primary ? palette.surface : palette.text;

  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({pressed}) => [styles.homeTile, primary && styles.homeTilePrimary, pressed && styles.pressed]}>
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.homeIcon, {width:size, height:size}]}>
      {icon === 'new' && <>
        <View style={{width:size * 0.55,height:5,backgroundColor:color,borderRadius:2}} />
        <View style={{position:'absolute',width:5,height:size * 0.55,backgroundColor:color,borderRadius:2}} />
      </>}
      {icon === 'open' && <View style={[styles.listIcon,{width:size * 0.7,height:size * 0.55}]}>
        {[0,1,2].map(line => <View key={line} style={{height:4,backgroundColor:color,borderRadius:1}} />)}
      </View>}
      {icon === 'return' && <View style={{width: size * 0.68, height: size * 0.58}}>
        <View style={[styles.returnCurve, {borderColor: color}]} />
        <View style={[styles.returnArrow, {borderColor: color}]} />
      </View>}
      {icon === 'scan' && <View style={[styles.scanIcon,{width:size * 0.76,height:size * 0.6}]}>
        {[4,2,5,3,2,4,5].map((width,index) => <View key={index} style={{width,height:'100%',backgroundColor:color}} />)}
      </View>}
    </View>
    <Text style={[styles.homeTileLabel,{color}]}>{label}</Text>
  </Pressable>;
}

function PendingWorkflow({initial, defaultDue, onChange, onBack, onPassCheckout}: {
  initial: 'new' | 'list'; defaultDue: string; onChange: () => void; onBack: () => void;
  onPassCheckout: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const alignFields = width / Math.max(1, fontScale) >= 620;
  const [page, setPage] = useState<'new' | 'list' | 'equipment' | 'review'>(initial);
  const [name, setName] = useState('');
  const [pass, setPass] = useState('');
  const [due, setDue] = useState(defaultDue);
  const [code, setCode] = useState('');
  const [draft, setDraft] = useState<PendingRental | null>(null);
  const [records, setRecords] = useState<PendingRental[]>([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [scanning, setScanning] = useState<'pass' | 'gear' | null>(null);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setFeedback('');
    try { await action(); }
    catch (error) { setFeedback(error instanceof Error ? error.message : 'Try again.'); }
    finally { setBusy(false); }
  }

  async function load(next = 0) {
    const result = await listPending(next);
    setRecords(result.rentals);
    setHasMore(result.hasMore);
    setOffset(next);
    setPage('list');
  }

  useEffect(() => {
    if (initial === 'list') void run(() => load());
  }, [initial]);

  function newRental() {
    setName('');setPass('');setDue(defaultDue);setFeedback('');setPage('new');
  }

  function updateGear(operation: 'add' | 'remove', gearId: string) {
    if (!draft || !gearId.trim()) return;
    void run(async () => {
      setDraft(await savePending(operation, {id:draft.id,revision:draft.revision,gearId}));
      setCode('');
      setFeedback(operation === 'add' ? 'Equipment added.' : 'Equipment removed.');
    });
  }

  async function complete(operation: 'finish' | 'discard') {
    if (!draft) return;
    await closePending(operation,draft,due);
    setDraft(null);
    setPage('list');
    setFeedback(operation === 'finish' ? 'Rental activated.' : 'Pending rental discarded.');
    onChange();
    await load();
  }

  if (scanning) {
    return <BarcodeScanner singleShot title={scanning === 'pass' ? 'Scan guest pass' : 'Scan equipment'}
      onCancel={() => setScanning(null)} onScan={value => {
        if (scanning === 'pass') setPass(value);
        else setCode(value);
        setScanning(null);
      }} />;
  }

  return <SafeAreaView style={styles.safe}><ScreenTransition route={page}>
    <ScrollView contentContainerStyle={[styles.checkoutPage, page === 'new' && styles.entryPage]} keyboardShouldPersistTaps="handled">
      <Text style={[styles.checkoutHeading, page === 'new' && styles.centerText]} accessibilityRole="header">{{
        new:'New rental',list:'Pending rentals',equipment:'Equipment assignment',review:'Review checkout',
      }[page]}</Text>
      {feedback ? <Text accessibilityLiveRegion="polite" style={styles.note}>{feedback}</Text> : null}
      {busy && <ActivityIndicator accessibilityLabel="Working" />}
      {page === 'new' && <>
        <RentalField label="Guest name" value={name} onChangeText={setName} maxLength={120} />
        <View style={[styles.checkoutFields, alignFields && styles.checkoutFieldsAcross]}>
          <View style={alignFields && styles.checkoutFieldGrow}>
            <RentalField label="Guest pass" value={pass} onChangeText={setPass} maxLength={120} />
          </View>
          <SecondaryButton label="Scan guest pass" onPress={() => setScanning('pass')} />
        </View>
        <RentalDatePicker value={due} onChange={setDue} />
        <PrimaryButton label="Save pending rental" disabled={busy || !name.trim() || !due}
          onPress={() => void run(async () => {
            await savePending('create',{guestName:name,passId:pass,dueDate:due});
            setPage('list');
            setFeedback('Pending rental saved.');
            onChange();
            await load();
          })} />
      </>}
      {page === 'list' && <>
        <PrimaryButton label="New rental" disabled={busy} onPress={newRental} />
        {!busy && !records.length && <Text style={styles.subtitle}>No pending rentals</Text>}
        {records.map(record => <View key={record.id} style={styles.checkoutRow}>
          <Text style={styles.subtitle}>{record.guestName} · {record.gear.length} {record.gear.length === 1 ? 'item' : 'items'}</Text>
          <SecondaryButton label={`Open rental for ${record.guestName}`} onPress={() => void run(async () => {
            const opened = await savePending('detail',{id:record.id});
            setDraft(opened);setDue(opened.dueDate);setCode('');setPage('equipment');
          })} />
        </View>)}
        {offset > 0 && <SecondaryButton label="Previous page" onPress={() => void run(() => load(offset - 50))} />}
        {hasMore && <SecondaryButton label="Next page" onPress={() => void run(() => load(offset + 50))} />}
        <SecondaryButton label="Refresh pending rentals" onPress={() => void run(() => load(offset))} />
        <SecondaryButton label="Check out by guest pass" onPress={onPassCheckout} />
      </>}
      {page === 'equipment' && draft && <>
        <Text style={styles.subtitle}>{draft.guestName}</Text>
        <RentalField label="Equipment barcode" value={code} onChangeText={setCode} maxLength={120} />
        <PrimaryButton label="Add equipment" disabled={busy || !code.trim()} onPress={() => updateGear('add',code)} />
        <SecondaryButton label="Scan equipment" onPress={() => setScanning('gear')} />
        <Text accessibilityRole="header" style={styles.checkoutSectionTitle}>Assigned equipment ({draft.gear.length})</Text>
        {draft.gear.map(item => <SecondaryButton key={item} label={`Remove ${item}`} onPress={() => updateGear('remove',item)} />)}
        <SecondaryButton label="Review checkout" onPress={() => {
          if (!busy && draft.gear.length) {setFeedback('');setPage('review');}
          else if (!busy) setFeedback('Add equipment before checkout.');
        }} />
        <SecondaryButton label="Back to pending rentals" onPress={() => void run(() => load(offset))} />
        <SecondaryButton label="Discard pending rental" onPress={() => Alert.alert('Discard this pending rental?',undefined,[
          {text:'Cancel',style:'cancel'},
          {text:'Discard',style:'destructive',onPress:() => void run(() => complete('discard'))},
        ])} />
      </>}
      {page === 'review' && draft && <>
        <Text style={styles.subtitle}>{draft.guestName} · {draft.gear.length} {draft.gear.length === 1 ? 'item' : 'items'}</Text>
        {draft.gear.map(item => <Text key={item} style={styles.subtitle}>{item}</Text>)}
        <RentalDatePicker value={due} onChange={setDue} />
        <PrimaryButton label="Finish rental" disabled={busy || !due} onPress={() => void run(() => complete('finish'))} />
        <SecondaryButton label="Back to equipment" onPress={() => {if (!busy) setPage('equipment');}} />
      </>}
      <SecondaryButton label="Back to dashboard" onPress={() => {if (!busy) onBack();}} />
    </ScrollView>
  </ScreenTransition></SafeAreaView>;
}

function RentalDatePicker({value, minimumDate, onChange}: {
  value: string;
  minimumDate?: Date;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return <View>
    <SecondaryButton label={`Due back · ${value || 'Choose date'}`} onPress={() => setOpen(!open)} />
    {open && <DateTimePicker themeVariant="light" mode="date" value={value ? new Date(value + 'T12:00:00') : tomorrow()}
      minimumDate={minimumDate} display={Platform.OS === 'ios' ? 'inline' : 'default'}
      presentation={Platform.OS === 'android' ? 'dialog' : 'inline'} accentColor={palette.primary}
      onDismiss={() => setOpen(false)} onValueChange={(_, selected) => {
        onChange(formatDate(selected));
        setOpen(false);
      }} />}
  </View>;
}

function RentalField({label, ...input}: {label: string} & React.ComponentProps<typeof TextInput>) {
  return <View>
    <Text style={styles.checkoutLabel}>{label}</Text>
    <TextInput {...input} accessibilityLabel={label} style={styles.checkoutInput} />
  </View>;
}

function InventorySearch({onScan,onBack}: {onScan: () => void; onBack: () => void}) {
  const [query,setQuery] = useState('');
  const [activeQuery,setActiveQuery] = useState('');
  const [offset,setOffset] = useState(0);
  const [result,setResult] = useState<Awaited<ReturnType<typeof searchInventory>>>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  async function search(q: string, next: number) {
    if (busy) return;
    setBusy(true);setError('');
    try {setResult(await searchInventory(q,next));setOffset(next);setActiveQuery(q);}
    catch (error) {setError(error instanceof Error ? error.message : 'Search failed.');}
    finally {setBusy(false);}
  }
  useEffect(() => {void search('',0);}, []);
  return <SafeAreaView style={styles.safe}>
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.heading} accessibilityRole="header">Inventory</Text>
      <RentalField label="Barcode, type or size" value={query} onChangeText={setQuery} maxLength={120} onSubmitEditing={() => void search(query,0)} />
      <PrimaryButton label="Search equipment" disabled={busy} onPress={() => void search(query,0)} />
      <SecondaryButton label="Scan equipment" onPress={onScan} />
      {busy && <ActivityIndicator accessibilityLabel="Searching" />}
      {error ? <Text accessibilityLiveRegion="polite" style={styles.note}>{error}</Text> : null}
      {result?.items.map(item => <Text key={item.gearId} style={styles.subtitle}>
        {item.gearId} · {item.gearType} {item.size} · {item.checkedOut ? 'Checked out' : item.status === 'ACTIVE' ? 'Available' : item.status}
      </Text>)}
      {result && !result.items.length && <Text style={styles.subtitle}>No matching equipment</Text>}
      {offset > 0 && <SecondaryButton label="Previous page" onPress={() => void search(activeQuery,offset - 50)} />}
      {result?.hasMore && <SecondaryButton label="Next page" onPress={() => void search(activeQuery,offset + 50)} />}
      <SecondaryButton label="Back to dashboard" onPress={onBack} />
    </ScrollView>
  </SafeAreaView>;
}

function openPage(page: 'privacy' | 'support') {
  void Linking.openURL(`https://rentals.jd2012.work/${page}.html`).catch(() => {
    Alert.alert('Could not open page', 'Please try again when your connection is available.');
  });
}

function AppMenu({ onChangeShop, onLock, disabled }: {
  onChangeShop?: () => void;
  onLock?: () => void;
  disabled?: boolean;
}) {
  const [page, setPage] = useState<'closed' | 'menu' | 'about'>('closed');
  const version = appConfig.expo.version;
  function close() { setPage('closed'); }
  function reportIssue() {
    const subject = encodeURIComponent(`Rental Inventory issue (${Platform.OS} ${version})`);
    void Linking.openURL(`mailto:Support@rentals.jd2012.work?subject=${subject}`).catch(() => openPage('support'));
  }
  return <>
    <Pressable style={styles.menuTrigger} accessibilityRole="button" accessibilityLabel="Open app menu"
      accessibilityState={{ disabled, expanded: page !== 'closed' }} disabled={disabled} onPress={() => setPage('menu')}>
      <View accessible={false} style={styles.menuIcon}>
        {[0, 1, 2].map(line => <View key={line} style={styles.menuLine} />)}
      </View>
    </Pressable>
    <Modal transparent visible={page !== 'closed'} onRequestClose={close}>
      <View style={styles.menuOverlay}><ScreenTransition route={page} menu>
        <ScrollView style={styles.menuCard} contentContainerStyle={styles.menuContent} bounces={false}
          accessibilityViewIsModal>
          <Text accessibilityRole="header" style={[styles.checkoutSectionTitle, styles.centerText]}>
            {page === 'about' ? 'About Rental Inventory' : 'App menu'}
          </Text>
          {page === 'about' ? <>
            <Text style={[styles.subtitle, styles.centerText]}>Version {version}</Text>
            <AppLinks />
            <SecondaryButton label="Report issue" onPress={reportIssue} />
            <SecondaryButton label="Back to app menu" onPress={() => setPage('menu')} />
          </> : <>
            {onChangeShop && <SecondaryButton label="Change shop" onPress={() => { close(); onChangeShop(); }} />}
            {onLock && <SecondaryButton label="Lock app" onPress={() => { close(); onLock(); }} />}
            <SecondaryButton label="About" onPress={() => setPage('about')} />
          </>}
          <SecondaryButton label="Close" onPress={close} />
        </ScrollView>
      </ScreenTransition></View>
    </Modal>
  </>;
}

function AppLinks() {
  return <View style={styles.appLinks}>
    <Pressable accessibilityRole="link" onPress={() => openPage('privacy')} style={styles.appLink}><Text style={styles.appLinkText}>Privacy policy</Text></Pressable>
    <Pressable accessibilityRole="link" onPress={() => openPage('support')} style={styles.appLink}><Text style={styles.appLinkText}>Support</Text></Pressable>
  </View>;
}

function PrimaryButton({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <Pressable disabled={disabled} onPress={onPress} accessibilityRole="button" accessibilityState={{ disabled }} style={({ pressed }) => [styles.primary, disabled && { opacity: 0.5 }, pressed && !disabled && styles.pressed]}><Text style={styles.primaryText}>{label}</Text></Pressable>;
}
function SecondaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}><Text style={styles.secondaryText}>{label}</Text></Pressable>;
}

function Card({ label, value }: { label: string; value: string }) {
  return <View style={styles.card}><Text style={styles.cardLabel}>{label}</Text><Text style={styles.cardValue}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.78 },
  safe: { flex: 1, backgroundColor: palette.canvas },
  flex: { flex: 1 },
  appLinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 20 },
  appLink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  appLinkText: { color: palette.focus, fontSize: 15, textDecorationLine: 'underline' },
  page: { flexGrow: 1, padding: 16, gap: 12, width: '100%', maxWidth: 720, alignSelf: 'center' },
  entryToolbar: { alignItems: 'flex-end', paddingHorizontal: 16, paddingTop: 8 },
  entryPage: { justifyContent: 'center', maxWidth: 480 },
  centerText: { textAlign: 'center' },
  homePage: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16, gap: 12, width: '100%', maxWidth: 1024, alignSelf: 'center' },
  homeHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  homeIdentity: { flex: 1, minWidth: 0 },
  homeTitle: { color: palette.text, fontSize: 24, fontWeight: '700', letterSpacing: -0.6 },
  homeShop: { color: palette.muted, marginTop: 4, fontSize: 14 },
  menuTrigger: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: palette.border, borderRadius: control.radius, backgroundColor: palette.surface },
  menuIcon: { width: 19, gap: 4 },
  menuLine: { height: 2, backgroundColor: palette.text },
  menuOverlay: { flex: 1, backgroundColor: '#162829bf', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 48 },
  menuCard: { flexGrow: 0, width: '100%', maxWidth: 320, maxHeight: '100%', alignSelf: 'center', backgroundColor: palette.surface, borderRadius: control.radius },
  menuContent: { padding: 16, gap: 12 },
  homeGrid: { flex: 1, gap: 8 },
  homeRow: { flex: 1, flexDirection: 'row', gap: 8 },
  homeRowStack: { flexDirection: 'column' },
  homeTile: { flex: 1, minWidth: 0, minHeight: 116, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface, borderRadius: control.radius, padding: 12, gap: 14, alignItems: 'center', justifyContent: 'center' },
  homeTilePrimary: { borderColor: palette.primary, backgroundColor: palette.primary },
  homeTileLabel: { fontSize: 20, lineHeight: 24, fontWeight: '700', textAlign: 'center' },
  homeIcon: { justifyContent: 'center', alignItems: 'center' },
  listIcon: { justifyContent: 'space-between' },
  scanIcon: { flexDirection: 'row', justifyContent: 'space-between' },
  returnCurve: { position: 'absolute', top: 0, right: 0, left: '18%', bottom: '17%', borderWidth: 4, borderLeftWidth: 0, borderTopRightRadius: 18, borderBottomRightRadius: 18 },
  returnArrow: { position: 'absolute', bottom: 0, left: 0, width: '28%', aspectRatio: 1, borderLeftWidth: 4, borderBottomWidth: 4, transform: [{ rotate: '45deg' }] },
  checkoutPage: { flexGrow: 1, padding: 16, paddingTop: 20, gap: 14, width: '100%', maxWidth: 720, alignSelf: 'center' },
  checkoutFields: { gap: 12 },
  checkoutFieldsAcross: { flexDirection: 'row', alignItems: 'flex-end' },
  checkoutFieldGrow: { flex: 1, minWidth: 0 },
  checkoutHeading: { fontSize: 28, fontWeight: '700', color: palette.text },
  checkoutSectionTitle: { fontSize: 18, fontWeight: '700', color: palette.text },
  checkoutLabel: { fontSize: 14, fontWeight: '700', color: palette.text, marginBottom: 4 },
  checkoutInput: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: control.radius, minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, fontSize: 16, color: palette.text },
  checkoutRow: { gap: 8, paddingBottom: 8, borderBottomWidth: 1, borderColor: palette.divider },
  centerPage: { justifyContent: 'center' },
  logo: { fontSize: 32, fontWeight: '800', color: palette.text },
  heading: { fontSize: 28, fontWeight: '800', color: palette.text },
  subtitle: { fontSize: 17, lineHeight: 24, color: palette.muted },
  eyebrow: { marginTop: 8, fontSize: 14, fontWeight: '700', color: palette.muted },
  input: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: control.radius, padding: 16, fontSize: 22, marginTop: 14 },
  note: { color: palette.muted, fontSize: 13, lineHeight: 18 },
  primary: { backgroundColor: palette.primary, minHeight: control.minHeight, justifyContent: 'center', borderRadius: control.radius, padding: 12, alignItems: 'center', marginTop: 4 },
  primaryText: { color: palette.surface, fontWeight: '800', fontSize: 17 },
  secondary: { minHeight: control.minHeight, justifyContent: 'center', borderWidth: 1, borderColor: palette.border, borderRadius: control.radius, padding: 12, alignItems: 'center' },
  secondaryText: { color: palette.text, fontWeight: '700', fontSize: 16 },
  action: { minHeight: control.minHeight, backgroundColor: palette.surface, borderRadius: control.radius, padding: 20, gap: 7, borderWidth: 1, borderColor: palette.divider },
  actionTitle: { fontSize: 20, fontWeight: '800' },
  muted: { color: palette.muted, fontSize: 15, lineHeight: 21 },
  section: { marginTop: 8, fontSize: 16, fontWeight: '800' },
  itemRow: { backgroundColor: palette.surface, borderRadius: control.radius, padding: 16, borderWidth: 1, borderColor: palette.divider },
  itemBarcode: { fontSize: 18, fontWeight: '800' },
  card: { paddingVertical: 10, borderBottomWidth: 1, borderColor: palette.divider },
  cardLabel: { color: palette.muted, fontSize: 12, fontWeight: '800', textTransform: 'none' },
  cardValue: { color: palette.text, fontSize: 20, fontWeight: '700', marginTop: 5 },
  dueDateSection: { backgroundColor: palette.surface, borderRadius: control.radius, padding: 16, borderWidth: 1, borderColor: palette.divider, gap: 10 },
  dateButton: { borderWidth: 1, borderColor: palette.border, borderRadius: control.radius, padding: 12, backgroundColor: palette.canvas },
  dateButtonText: { fontSize: 22, fontWeight: '800', color: palette.text },
  dateButtonHint: { marginTop: 3, color: palette.muted, fontSize: 12 },
  pickerCard: { backgroundColor: palette.surface, borderRadius: control.radius, padding: 12, borderWidth: 1, borderColor: palette.divider },
  errorCard: { backgroundColor: palette.surface, borderRadius: control.radius, padding: 16, borderWidth: 1, borderColor: '#fecaca' },
  errorText: { color: palette.danger, fontSize: 16, lineHeight: 22, fontWeight: '600' },
});
