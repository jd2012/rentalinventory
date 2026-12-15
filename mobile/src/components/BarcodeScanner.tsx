import {Pressable} from './Motion';
import { control, palette } from '../theme';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';

export function BarcodeScanner({
  title,
  onScan,
  onCancel,
  onSearch,
  statusMessage,
  singleShot = false,
}: {
  title: string;
  onScan: (barcode: string) => void | Promise<void>;
  onCancel: () => void;
  onSearch?: () => void;
  statusMessage?: string | null;
  singleShot?: boolean;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [locked, setLocked] = useState(false);
  const [manualEntry, setManualEntry] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [lastScan, setLastScan] = useState<string | null>(null);
  const [localStatus, setLocalStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!permission) return;
    if (!permission.granted && permission.canAskAgain) requestPermission();
  }, [permission, requestPermission]);

  async function handleScan(data: string) {
    const barcode = data.trim();
    if (!barcode || locked) return;

    setLocked(true);
    setLastScan(barcode);
    setLocalStatus(singleShot ? `Barcode read: ${barcode}.` : null);

    try {
      await Promise.race([
        Promise.resolve(onScan(barcode)),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Scanner callback timed out after 8 seconds.')), 8000)
        ),
      ]);

      if (singleShot) {
        // If the parent did not navigate away, allow its status message to become visible.
        setLocalStatus(null);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown scan error';
      setLocalStatus(message);
      setLocked(false);
    } finally {
      if (!singleShot) {
        // Gear/lookup screens may intentionally scan multiple items.
        setTimeout(() => setLocked(false), 900);
      }
    }
  }

  function openManualEntry() {
    if (locked) return;
    setTorchEnabled(false);
    setBarcodeInput('');
    setLocalStatus(null);
    setManualEntry(true);
  }

  if (manualEntry) {
    return (
      <SafeAreaView style={styles.manualRoot}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.manualPage} keyboardShouldPersistTaps="handled">
            <Text style={styles.manualTitle}>{title}</Text>
            <Text style={styles.message}>Type the barcode exactly as printed on the pass or equipment.</Text>
            <TextInput
              accessibilityLabel="Barcode"
              placeholder="Barcode"
              value={barcodeInput}
              onChangeText={setBarcodeInput}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              editable={!locked}
              returnKeyType="done"
              onSubmitEditing={() => { void handleScan(barcodeInput); }}
              style={styles.input}
            />
            {localStatus || statusMessage ? <Text style={styles.message}>{localStatus || statusMessage}</Text> : null}
            <Pressable accessibilityRole="button" disabled={locked || !barcodeInput.trim()} style={[styles.button, (locked || !barcodeInput.trim()) && styles.disabled]} onPress={() => { void handleScan(barcodeInput); }}>
              <Text style={styles.buttonText}>{locked ? 'Processing…' : 'Use barcode'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={locked} style={styles.link} onPress={() => setManualEntry(false)}><Text>Back to scanner</Text></Pressable>
            <Pressable accessibilityRole="button" style={styles.link} onPress={onCancel}><Text>Cancel</Text></Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  if (!permission || !permission.granted) {
    return (
      <View style={styles.center}>
        <Text style={styles.message}>{!permission ? 'Checking camera permission…' : 'Camera access is required to scan barcodes.'}</Text>
        {permission && <Pressable style={styles.button} onPress={requestPermission}><Text style={styles.buttonText}>Allow camera</Text></Pressable>}
        <Pressable accessibilityRole="button" style={styles.button} onPress={openManualEntry}><Text style={styles.buttonText}>Type barcode</Text></Pressable>
        {onSearch && <Pressable accessibilityRole="button" style={styles.link} onPress={onSearch}><Text>Inventory search</Text></Pressable>}
        <Pressable style={styles.link} onPress={onCancel}><Text>Cancel</Text></Pressable>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torchEnabled}
        onBarcodeScanned={locked ? undefined : ({ data }) => {
          void handleScan(data);
        }}
      />
      <View style={styles.overlay}>
        <Text style={styles.title}>{title}</Text>
        <View style={styles.target} />
        <Text style={styles.help} accessibilityLiveRegion="polite">
          {localStatus ||
            statusMessage ||
            (locked
              ? `Read ${lastScan ?? 'barcode'} — processing…`
              : 'Center the barcode inside the box.')}
        </Text>
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={torchEnabled ? 'Turn flashlight off' : 'Turn flashlight on'}
            accessibilityState={{ selected: torchEnabled }}
            style={[styles.cancel, torchEnabled && styles.torchActive]}
            onPress={() => setTorchEnabled((enabled) => !enabled)}
          >
            <Text style={styles.cancelText}>{torchEnabled ? 'Flashlight: On' : 'Flashlight: Off'}</Text>
          </Pressable>
        <Pressable accessibilityRole="button" disabled={locked} style={[styles.cancel, locked && styles.disabled]} onPress={openManualEntry}><Text style={styles.cancelText}>Type barcode</Text></Pressable>
        {onSearch && <Pressable accessibilityRole="button" disabled={locked} style={styles.cancel} onPress={onSearch}><Text style={styles.cancelText}>Inventory search</Text></Pressable>}
        <Pressable accessibilityRole="button" style={styles.cancel} onPress={onCancel}><Text style={styles.cancelText}>Cancel</Text></Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  manualRoot: { flex: 1, backgroundColor: palette.canvas },
  manualPage: { flexGrow: 1, padding: 24, gap: 18, justifyContent: 'center' },
  manualTitle: { fontSize: 26, fontWeight: '700', textAlign: 'center' },
  input: { backgroundColor: '#fff', color: palette.text, borderWidth: 1, borderColor: palette.border, borderRadius: control.radius, padding: 16, fontSize: 22 },
  actions: { gap: 8, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', flexWrap: 'wrap' },
  disabled: { opacity: 0.5 },
  root: { flex: 1, backgroundColor: '#000' },
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 16, paddingHorizontal: 16, gap: 8 },
  title: { color: '#fff', fontSize: 24, fontWeight: '700', textAlign: 'center' },
  target: { width: '88%', maxHeight: 180, flexShrink: 1, aspectRatio: 2.2, borderWidth: 3, borderColor: '#fff', borderRadius: control.radius, backgroundColor: 'transparent' },
  help: { color: '#fff', fontSize: 16, textAlign: 'center' },
  cancel: { backgroundColor: 'rgba(0,0,0,0.65)', paddingHorizontal: 12, paddingVertical: 10, minHeight: control.minHeight, justifyContent: 'center', borderRadius: control.radius },
  torchActive: { backgroundColor: palette.primary },
  cancelText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 18 },
  message: { textAlign: 'center', fontSize: 17 },
  button: { backgroundColor: palette.primary, borderRadius: control.radius, paddingHorizontal: 20, paddingVertical: 14 },
  buttonText: { color: '#fff', fontWeight: '700' },
  link: { padding: 10 },
});
