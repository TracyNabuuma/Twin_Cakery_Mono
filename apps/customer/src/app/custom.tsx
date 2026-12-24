import DateTimePicker from '@react-native-community/datetimepicker';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { RecordingPresets, requestRecordingPermissionsAsync, useAudioRecorder } from 'expo-audio';
import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { CalendarDays, Camera, FileAudio, FileVideo, ImagePlus, Mic, Video, X } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import { formatUGX, validateCustomCake, type CustomCakeRequest } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Btn, Card, Chip, Field, Toast } from '@/components/ui';
import { useSession } from '@/store/session';

const FLAVOURS = ['Vanilla', 'Chocolate', 'Red velvet', 'Lemon', 'Marble'];
const FILLINGS = ['Buttercream', 'Cream cheese', 'Chocolate ganache', 'Caramel', 'Fresh cream & fruit'];
const OCCASIONS = ['Birthday', 'Wedding', 'Anniversary', 'Baby shower', 'Graduation', 'Other'];
const MAX_PHOTOS = 2;
const MAX_BYTES = { photo: 5 * 1024 * 1024, audio: 10 * 1024 * 1024, video: 20 * 1024 * 1024 };

type RefKind = 'photo' | 'audio' | 'video';
type UploadedRef = { name: string; url: string };

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function prettyDate(ymd: string): string {
  const date = new Date(`${ymd}T00:00:00`);
  if (Number.isNaN(date.getTime())) return ymd;
  return date.toLocaleDateString('en-UG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function tomorrow(): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + 1);
  return date;
}

function inferMime(name: string, kind: RefKind): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
    m4a: 'audio/mp4', mp3: 'audio/mpeg', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg',
    mp4: 'video/mp4', mov: 'video/quicktime', '3gp': 'video/3gpp',
  };
  if (ext === 'webm') return kind === 'video' ? 'video/webm' : 'audio/webm';
  return map[ext] ?? (kind === 'photo' ? 'image/jpeg' : kind === 'audio' ? 'audio/mp4' : 'video/mp4');
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      resolve(result.includes(',') ? (result.split(',')[1] ?? result) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function toDataUrl(uri: string, name: string, kind: RefKind, mimeType?: string, base64?: string | null) {
  const mime = (mimeType ?? '').startsWith(kind === 'photo' ? 'image/' : kind === 'audio' ? 'audio/' : 'video/')
    ? (mimeType as string)
    : inferMime(name, kind);
  let data = base64 ?? null;
  if (!data) {
    if (Platform.OS === 'web') {
      const res = await fetch(uri);
      const blob = await res.blob();
      data = await blobToBase64(blob);
    } else {
      const FileSystem = await import('expo-file-system/legacy');
      data = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    }
  }
  return `data:${mime};base64,${data}`;
}

export default function CustomCakeScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const session = useSession((s) => s.session);
  const [occasion, setOccasion] = useState('Birthday');
  const [servings, setServings] = useState('12');
  const [tiers, setTiers] = useState('1');
  const [flavour, setFlavour] = useState('Vanilla');
  const [filling, setFilling] = useState('Buttercream');
  const [message, setMessage] = useState('');
  const [neededFor, setNeededFor] = useState('');
  const [budget, setBudget] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [requests, setRequests] = useState<CustomCakeRequest[]>([]);
  const [photos, setPhotos] = useState<UploadedRef[]>([]);
  const [audio, setAudio] = useState<UploadedRef | null>(null);
  const [video, setVideo] = useState<UploadedRef | null>(null);
  const [uploading, setUploading] = useState<RefKind | ''>('');
  const [recordingAudio, setRecordingAudio] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [pickedDate, setPickedDate] = useState<Date | null>(null);

  const customerId = session?.user.id ?? null;
  const minDate = tomorrow();

  const loadRequests = useCallback(async () => {
    if (customerId && customerId !== 'cust-guest') {
      setRequests(await api.orders.customRequests(customerId));
    }
  }, [customerId]);

  useFocusEffect(
    useCallback(() => {
      loadRequests();
    }, [loadRequests]),
  );

  const uploadRef = async (kind: RefKind, name: string, dataUrl: string): Promise<UploadedRef | null> => {
    setUploading(kind);
    try {
      const result = await api.orders.uploadCustomReference(kind, dataUrl);
      return { name, url: result.url };
    } catch (err) {
      setErrors((prev) => ({ ...prev, media: err instanceof Error ? err.message : 'Could not upload the file.' }));
      return null;
    } finally {
      setUploading('');
    }
  };

  const pickPhoto = async () => {
    if (photos.length >= MAX_PHOTOS) return;
    setErrors((prev) => ({ ...prev, media: '' }));
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setErrors((prev) => ({ ...prev, media: 'Allow photo access to attach reference photos.' }));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: false,
      quality: 0.8,
      base64: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    const name = asset.fileName ?? `photo-${Date.now()}.jpg`;
    if (asset.fileSize && asset.fileSize > MAX_BYTES.photo) {
      setErrors((prev) => ({ ...prev, media: 'Keep each photo under 5 MB.' }));
      return;
    }
    const dataUrl = await toDataUrl(asset.uri, name, 'photo', asset.mimeType, asset.base64);
    const uploaded = await uploadRef('photo', name, dataUrl);
    if (uploaded) setPhotos((prev) => [...prev, uploaded].slice(0, MAX_PHOTOS));
  };

  const takePhoto = async () => {
    if (photos.length >= MAX_PHOTOS) return;
    setErrors((prev) => ({ ...prev, media: '' }));
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setErrors((prev) => ({ ...prev, media: 'Allow camera access to take reference photos.' }));
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8, base64: true });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    const name = asset.fileName ?? `photo-${Date.now()}.jpg`;
    if (asset.fileSize && asset.fileSize > MAX_BYTES.photo) {
      setErrors((prev) => ({ ...prev, media: 'Keep each photo under 5 MB.' }));
      return;
    }
    const dataUrl = await toDataUrl(asset.uri, name, 'photo', asset.mimeType, asset.base64);
    const uploaded = await uploadRef('photo', name, dataUrl);
    if (uploaded) setPhotos((prev) => [...prev, uploaded].slice(0, MAX_PHOTOS));
  };

  const recordVideo = async () => {
    if (video) return;
    setErrors((prev) => ({ ...prev, media: '' }));
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setErrors((prev) => ({ ...prev, media: 'Allow camera access to record a reference video.' }));
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['videos'], videoMaxDuration: 60 });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    const name = asset.fileName ?? `video-${Date.now()}.mp4`;
    if (asset.fileSize && asset.fileSize > MAX_BYTES.video) {
      setErrors((prev) => ({ ...prev, media: 'Keep the video under 20 MB.' }));
      return;
    }
    const dataUrl = await toDataUrl(asset.uri, name, 'video', asset.mimeType, asset.base64);
    const uploaded = await uploadRef('video', name, dataUrl);
    if (uploaded) setVideo(uploaded);
  };

  const recordAudio = async () => {
    if (audio) return;
    setErrors((prev) => ({ ...prev, media: '' }));
    if (recordingAudio) {
      setRecordingAudio(false);
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) return;
      const name = uri.split('/').pop() || `audio-${Date.now()}.m4a`;
      const dataUrl = await toDataUrl(uri, name, 'audio');
      const uploaded = await uploadRef('audio', name, dataUrl);
      if (uploaded) setAudio(uploaded);
      return;
    }
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      setErrors((prev) => ({ ...prev, media: 'Allow microphone access to record audio.' }));
      return;
    }
    await recorder.prepareToRecordAsync();
    recorder.record();
    setRecordingAudio(true);
  };

  const pickMedia = async (kind: 'audio' | 'video') => {
    setErrors((prev) => ({ ...prev, media: '' }));
    const result = await DocumentPicker.getDocumentAsync({
      type: kind === 'audio' ? ['audio/*'] : ['video/*'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    const name = asset.name || `${kind}-${Date.now()}`;
    if (asset.size && asset.size > MAX_BYTES[kind]) {
      setErrors((prev) => ({ ...prev, media: kind === 'audio' ? 'Keep the audio under 10 MB.' : 'Keep the video under 20 MB.' }));
      return;
    }
    const dataUrl = await toDataUrl(asset.uri, name, kind, asset.mimeType, asset.base64);
    const uploaded = await uploadRef(kind, name, dataUrl);
    if (!uploaded) return;
    if (kind === 'audio') setAudio(uploaded);
    else setVideo(uploaded);
  };

  const onDateChange = (event: { type?: string }, date?: Date) => {
    if (Platform.OS !== 'ios') setShowDatePicker(false);
    if (event.type === 'dismissed') return;
    if (date) {
      setPickedDate(date);
      setNeededFor(toYmd(date));
      setErrors((prev) => ({ ...prev, neededFor: '' }));
    }
  };

  const submit = async () => {
    if (uploading || recordingAudio) {
      setErrors({ form: 'Wait for the recording or upload to finish.' });
      return;
    }
    const draft = {
      occasion, servings: Number(servings), tiers: Number(tiers), flavour, filling, message,
      neededFor, budget: Number(budget.replace(/\D/g, '')), notes,
    };
    const nextErrors = validateCustomCake(draft);
    setErrors(nextErrors as Record<string, string>);
    if (Object.keys(nextErrors).length > 0) return;
    if (!customerId) {
      router.push('/phone');
      return;
    }
    setSaving(true);
    try {
      await api.orders.submitCustomRequest(customerId, {
        ...draft,
        referencePhotoNames: photos.map((p) => p.name),
        referencePhotos: photos.map((p) => p.url),
        referenceAudio: audio?.url ?? null,
        referenceVideo: video?.url ?? null,
      });
      setToast('Request sent! We will send you a quote.');
      setTimeout(() => setToast(''), 2500);
      setMessage('');
      setBudget('');
      setNotes('');
      setNeededFor('');
      setPickedDate(null);
      setPhotos([]);
      setAudio(null);
      setVideo(null);
      await loadRequests();
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Could not send the request.' });
    } finally {
      setSaving(false);
    }
  };

  const labelStyle = { color: theme.text, fontWeight: '700' as const };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title="Custom cake" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 120, gap: 12 }} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
        {toast ? <Toast message={toast} /> : null}
        <Text style={{ color: theme.textMuted }}>
          Tell us what you have in mind. Our team reviews your request and sends a quote you can accept.
        </Text>

        <Text style={labelStyle}>Occasion</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {OCCASIONS.map((item) => (
            <Chip key={item} label={item} selected={occasion === item} onPress={() => setOccasion(item)} />
          ))}
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="Servings" value={servings} onChangeText={setServings} keyboardType="number-pad" error={errors.servings} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Tiers" value={tiers} onChangeText={setTiers} keyboardType="number-pad" error={errors.tiers} />
          </View>
        </View>

        <Text style={labelStyle}>Flavour</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FLAVOURS.map((item) => (
            <Chip key={item} label={item} selected={flavour === item} onPress={() => setFlavour(item)} />
          ))}
        </View>

        <Text style={labelStyle}>Filling</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FILLINGS.map((item) => (
            <Chip key={item} label={item} selected={filling === item} onPress={() => setFilling(item)} />
          ))}
        </View>

        <Field label="Message on cake (optional)" value={message} onChangeText={setMessage} placeholder="Happy Birthday Amina!" />

        <View style={{ gap: 6 }}>
          <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '600' }}>Needed for</Text>
          {Platform.OS === 'web' ? (
            <Field
              value={neededFor}
              onChangeText={setNeededFor}
              placeholder="YYYY-MM-DD"
              error={errors.neededFor}
            />
          ) : (
            <>
              <Pressable
                onPress={() => setShowDatePicker((v) => !v)}
                style={[styles.dateField, { backgroundColor: theme.surface, borderColor: errors.neededFor ? theme.danger : theme.border }]}
              >
                <Text style={{ color: neededFor ? theme.text : theme.textMuted, fontSize: 16, flex: 1 }}>
                  {neededFor ? prettyDate(neededFor) : 'Pick a date'}
                </Text>
                <CalendarDays size={18} color={theme.accentText} />
              </Pressable>
              {showDatePicker ? (
                <View style={[styles.datePickerWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <DateTimePicker
                    value={pickedDate ?? minDate}
                    mode="date"
                    display={Platform.OS === 'ios' ? 'inline' : 'calendar'}
                    minimumDate={minDate}
                    onChange={onDateChange}
                  />
                  {Platform.OS === 'ios' ? (
                    <Pressable onPress={() => setShowDatePicker(false)} style={styles.dateDone}>
                      <Text style={{ color: theme.accentText, fontWeight: '700' }}>Done</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
              {errors.neededFor ? <Text style={{ color: theme.danger, fontSize: 12 }}>{errors.neededFor}</Text> : null}
            </>
          )}
        </View>

        <Field
          label="Budget in UGX"
          value={budget}
          onChangeText={setBudget}
          keyboardType="number-pad"
          placeholder="250000"
          error={errors.budget}
        />

        <View style={{ gap: 8 }}>
          <Text style={labelStyle}>Reference photos (up to {MAX_PHOTOS})</Text>
          {photos.length > 0 ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {photos.map((photo) => (
                <View key={photo.url} style={[styles.thumbWrap, { borderColor: theme.border }]}>
                  <Image source={{ uri: photo.url }} style={styles.thumb} resizeMode="cover" />
                  <Pressable
                    onPress={() => setPhotos((prev) => prev.filter((p) => p.url !== photo.url))}
                    style={[styles.removeChip, { backgroundColor: theme.danger }]}
                    hitSlop={8}
                    accessibilityLabel="Remove photo"
                  >
                    <X size={12} color="#FFFFFF" />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
          {photos.length < MAX_PHOTOS ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                onPress={pickPhoto}
                disabled={uploading === 'photo'}
                style={[styles.iconBtn, { borderColor: theme.border, backgroundColor: theme.surface, opacity: uploading === 'photo' ? 0.6 : 1 }]}
                accessibilityLabel="Choose photo"
              >
                {uploading === 'photo' ? <ActivityIndicator color={theme.accentText} /> : <ImagePlus size={20} color={theme.accentText} />}
                <Text style={{ color: theme.accentText, fontWeight: '600', fontSize: 13 }}>Choose Photo</Text>
              </Pressable>
              <Pressable
                onPress={takePhoto}
                disabled={uploading === 'photo'}
                style={[styles.iconBtn, { borderColor: theme.border, backgroundColor: theme.surface, opacity: uploading === 'photo' ? 0.6 : 1 }]}
                accessibilityLabel="Take photo"
              >
                {uploading === 'photo' ? <ActivityIndicator color={theme.accentText} /> : <Camera size={20} color={theme.accentText} />}
                <Text style={{ color: theme.accentText, fontWeight: '600', fontSize: 13 }}>Take Photo</Text>
              </Pressable>
            </View>
          ) : null}

          {audio ? (
            <View style={[styles.fileRow, { borderColor: theme.border, backgroundColor: theme.surface }]}>
              <Mic size={18} color={theme.accentText} />
              <Text style={{ color: theme.text, fontWeight: '600', flex: 1 }} numberOfLines={1}>{audio.name}</Text>
              <Pressable onPress={() => setAudio(null)} hitSlop={8} accessibilityLabel="Remove audio">
                <X size={18} color={theme.textMuted} />
              </Pressable>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                onPress={() => pickMedia('audio')}
                disabled={uploading === 'audio' || recordingAudio}
                style={[styles.iconBtn, { borderColor: theme.border, backgroundColor: theme.surface, opacity: uploading === 'audio' || recordingAudio ? 0.6 : 1 }]}
                accessibilityLabel="Choose audio"
              >
                {uploading === 'audio' ? <ActivityIndicator color={theme.accentText} /> : <FileAudio size={20} color={theme.accentText} />}
                <Text style={{ color: theme.accentText, fontWeight: '600', fontSize: 13 }}>Choose Audio</Text>
              </Pressable>
              <Pressable
                onPress={recordAudio}
                disabled={uploading === 'audio'}
                style={[styles.iconBtn, { borderColor: theme.border, backgroundColor: theme.surface, opacity: uploading === 'audio' ? 0.6 : 1 }]}
                accessibilityLabel={recordingAudio ? 'Stop recording' : 'Record audio'}
              >
                {uploading === 'audio' ? <ActivityIndicator color={theme.accentText} /> : <Mic size={20} color={theme.accentText} />}
                <Text style={{ color: theme.accentText, fontWeight: '600', fontSize: 13 }}>{recordingAudio ? 'Stop' : 'Record Audio'}</Text>
              </Pressable>
            </View>
          )}

          {video ? (
            <View style={[styles.fileRow, { borderColor: theme.border, backgroundColor: theme.surface }]}>
              <Video size={18} color={theme.accentText} />
              <Text style={{ color: theme.text, fontWeight: '600', flex: 1 }} numberOfLines={1}>{video.name}</Text>
              <Pressable onPress={() => setVideo(null)} hitSlop={8} accessibilityLabel="Remove video">
                <X size={18} color={theme.textMuted} />
              </Pressable>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                onPress={() => pickMedia('video')}
                disabled={uploading === 'video'}
                style={[styles.iconBtn, { borderColor: theme.border, backgroundColor: theme.surface, opacity: uploading === 'video' ? 0.6 : 1 }]}
                accessibilityLabel="Choose video"
              >
                {uploading === 'video' ? <ActivityIndicator color={theme.accentText} /> : <FileVideo size={20} color={theme.accentText} />}
                <Text style={{ color: theme.accentText, fontWeight: '600', fontSize: 13 }}>Choose Video</Text>
              </Pressable>
              <Pressable
                onPress={recordVideo}
                disabled={uploading === 'video'}
                style={[styles.iconBtn, { borderColor: theme.border, backgroundColor: theme.surface, opacity: uploading === 'video' ? 0.6 : 1 }]}
                accessibilityLabel="Record video"
              >
                {uploading === 'video' ? <ActivityIndicator color={theme.accentText} /> : <Camera size={20} color={theme.accentText} />}
                                <Text style={{ color: theme.accentText, fontWeight: '600', fontSize: 13 }}>Record Video</Text>

                
              </Pressable>
            </View>
          )}
          {errors.media ? <Text style={{ color: theme.danger, fontSize: 12 }}>{errors.media}</Text> : null}
        </View>

        <Text style={labelStyle}>Anything else?</Text>
        <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="Colours, theme, allergies, delivery notes…" multiline />
        {errors.form ? <Text style={{ color: theme.danger }}>{errors.form}</Text> : null}

        {requests.length > 0 ? (
          <View style={{ marginTop: 8, gap: 8 }}>
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>Your requests</Text>
            {requests.map((request) => (
              <Card key={request.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>{request.occasion} · {request.servings} servings</Text>
                  <Text style={{ color: request.status === 'quoted' ? theme.success : theme.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'capitalize' }}>
                    {request.status}
                  </Text>
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                  {request.flavour} · {request.filling} · {request.tiers} tier(s)
                </Text>
                {request.quoteAmount ? (
                  <Text style={{ color: theme.accentText, fontWeight: '700', marginTop: 4 }}>Quote: {formatUGX(request.quoteAmount)}</Text>
                ) : null}
              </Card>
            ))}
          </View>
        ) : null}

        <Pressable onPress={() => router.back()} style={{ alignSelf: 'center', padding: 8 }}>
          <Text style={{ color: theme.textMuted }}>Close</Text>
        </Pressable>
      </ScrollView>
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 16 }}>
        <Btn label="Send quote request" variant="strong" loading={saving} onPress={submit} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dateField: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  datePickerWrap: { borderWidth: 1, borderRadius: 14, overflow: 'hidden' as const },
  dateDone: { alignSelf: 'flex-end' as const, paddingHorizontal: 16, paddingVertical: 8 },
  attachBtn: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 8,
    borderWidth: 1.5,
    borderStyle: 'dashed' as const,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  iconBtn: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 6,
    borderWidth: 1.5,
    borderStyle: 'dashed' as const,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  fileRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  thumbWrap: { width: 84, height: 84, borderRadius: 12, borderWidth: 1, overflow: 'hidden' as const },
  thumb: { width: '100%' as const, height: '100%' as const },
  removeChip: {
    position: 'absolute' as const,
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
});
