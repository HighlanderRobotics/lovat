import * as scouting from '../../lib/api/scouting';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Camera, CameraView, type PermissionResponse } from 'expo-camera';
import { Button, Message, Page, styles } from '../../components/ui';
import { useDashboard } from '../../lib/navigation/navigation';
import { assembledReport, parseChunk, type Chunk } from '../../features/scouting/report-qr';
import { scannerCanRead } from '../../features/scouting/scanner-lifecycle';

export function ReportScanner({ current }: { current: boolean }) {
  const { back, notice, scheduleState } = useDashboard();
  const [permission, setPermission] = useState<PermissionResponse>();
  const [permissionError, setPermissionError] = useState(false);
  const permissionRequest = useRef(0);
  const checkPermission = useCallback(async (prompt = false) => {
    const requestId = ++permissionRequest.current;
    setPermissionError(false);
    setPermission(undefined);
    try {
      const next = await (prompt ? Camera.requestCameraPermissionsAsync() : Camera.getCameraPermissionsAsync());
      if (requestId === permissionRequest.current) setPermission(next);
    } catch {
      if (requestId === permissionRequest.current) setPermissionError(true);
    }
  }, []);
  const [chunks, setChunks] = useState<Chunk[]>([]);
  const latest = useRef<Chunk[]>([]);
  const previous = useRef('');
  const submitting = useRef(false);
  const conflict = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [appState, setAppState] = useState(AppState.currentState);
  const cameraVisible = scannerCanRead(current, appState, permission?.granted === true) &&
    !busy && !conflict.current && (!chunks.length || chunks.length < chunks[0].total);
  const canAcceptCameraEvent = useRef(false);
  useEffect(() => {
    if (!current) return;
    // The OS settings screen returns to this mounted route. Read the current
    // grant before reopening the camera; do not reuse a previous session's grant.
    const updateAppState = (next: typeof AppState.currentState) => {
      setAppState(next);
      if (next === 'active') void checkPermission();
      else { ++permissionRequest.current; setPermission(undefined); }
    };
    const subscription = AppState.addEventListener('change', updateAppState);
    updateAppState(AppState.currentState);
    return () => { subscription.remove(); ++permissionRequest.current; };
  }, [current, checkPermission]);
  useLayoutEffect(() => {
    canAcceptCameraEvent.current = cameraVisible;
    return () => { canAcceptCameraEvent.current = false; };
  }, [cameraVisible]);
  let report: ReturnType<typeof assembledReport> = null;
  try { report = assembledReport(chunks); } catch { /* Show the unreadable status below. */ }
  const matchType = report?.matchType === 'ELIMINATION' ? 'Elimination' : report?.matchType === 'PRACTICE' ? 'Practice' : 'Qualification';

  function clear() {
    latest.current = [];
    previous.current = '';
    conflict.current = false;
    setChunks([]);
    setError(undefined);
  }
  function detect(value: string) {
    if (!canAcceptCameraEvent.current || AppState.currentState !== 'active' || submitting.current || conflict.current || previous.current === value || (latest.current.length > 0 && latest.current.length >= latest.current[0].total)) return;
    previous.current = value;
    let chunk: Chunk;
    try { chunk = parseChunk(value); }
    catch { setError('That QR code is not from Lovat Collection.'); return; }
    const first = latest.current[0];
    if (first && (first.uuid !== chunk.uuid || first.total !== chunk.total)) {
      setError('Clear the previous report before scanning another.');
      return;
    }
    const replacement = latest.current.find(item => item.index === chunk.index);
    if (replacement) {
      if (replacement.data !== chunk.data) {
        conflict.current = true;
        setError('Conflicting QR codes. Clear and scan the report again.');
      }
      return;
    }
    setError(undefined);
    latest.current = [...latest.current, chunk];
    setChunks(latest.current);
  }
  async function upload() {
    if (!report || submitting.current || conflict.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      await scouting.uploadReport(report);
      notice('Report uploaded');
      scheduleState.reload();
      clear();
    } catch (cause) {
      setError((cause as Error).message);
    } finally { submitting.current = false; setBusy(false); }
  }

  const status = report ? report.teamNumber + ' · ' + matchType + ' ' + report.matchNumber
    : !chunks.length ? 'Scan QR codes from Lovat Collection'
    : chunks.length === chunks[0].total ? 'The scanned report is unreadable' : 'Scanned ' + chunks.length + ' of ' + chunks[0].total + ' codes';
  return <Page title="Scan QR Codes" back={back} footer={<>
    <View style={styles.flexText}><Button label="Clear" secondary disabled={!chunks.length || busy} onPress={clear} /></View>
    <View style={styles.flexText}><Button label="Upload Report" disabled={!report || busy || conflict.current} onPress={() => void upload()} /></View>
  </>}>
    <Message loading={!permission && !permissionError}
      error={permissionError ? 'Could not check camera access.' : undefined}
      retry={() => void checkPermission()} />
    {permission?.granted ? <>
      {cameraVisible && <View style={{ aspectRatio: 1, borderRadius: 16, overflow: 'hidden' }}>
        <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={event => detect(event.data)} />
        <View testID="qr-scanner-guides" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={{ position: 'absolute', top: '8%', bottom: '8%', left: '8%', right: '8%' }}>
          <Image source={require('../../../assets/scouting/qr-guide-lines.png')} style={StyleSheet.absoluteFill} contentFit="fill" accessible={false} />
        </View>
      </View>}
      <Text style={[styles.text, { textAlign: 'center' }]}>{status}</Text>
    </> : permission && (permission.canAskAgain
      ? <Button label="Allow Camera Access" onPress={() => void checkPermission(true)} />
      : <Button label="Open Camera Settings" onPress={() => void Linking.openSettings().catch(() => setError('Could not open camera settings.'))} />)}
    <Message error={error} />
  </Page>;
}
