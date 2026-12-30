import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image, type ImageSource } from 'expo-image';
import { IconButton, styles } from '../ui';
import { answerPhotos, photoIndex } from '../../features/forms/answer-photos';
import { request } from '../../lib/api/client';
import { robotPhoto } from '../../features/competition/robot-photos';

export function FormPhotoCarousel({ answer, event, label, previewOnly = false }: {
  answer: unknown; event?: string; label: string; previewOnly?: boolean;
}) {
  const photos = answerPhotos(answer).flatMap((photo): (ImageSource | number | string)[] => {
    if(photo.kind === 'bucket') return [photo.ref];
    if (photo.kind === 'remote') return [{ uri: photo.uri }];
    const source = robotPhoto(photo.event ?? event, photo.team);
    return source == null ? [] : [source];
  });
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const active = photoIndex(index, 0, photos.length);
  const source = photos[active];
  const ref = typeof source === 'string' ? source : undefined;
  const [loaded, setLoaded] = useState<{ref:string;data:string}>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!ref) return;
    setFailed(false);
    setLoaded(undefined);
    const controller = new AbortController();
    request<{data:string}>('/v1/manager/form-photos?ref='+encodeURIComponent(ref),{signal:controller.signal}).then(result => {
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(result.data)) throw new Error('Invalid photo');
      if (!controller.signal.aborted) setLoaded({ref,data:result.data});
    }).catch(() => { if(!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  },[ref,attempt]);
  const imageSource = ref ? loaded?.ref === ref ? {uri:loaded.data} : undefined : source as ImageSource | number;
  if (!photos.length) return <Text style={styles.caption}>No photo</Text>;
  const position = 'Photo ' + (active + 1) + ' of ' + photos.length;
  const step = (direction: number) => setIndex(previous => photoIndex(previous, direction, photos.length));
  const photo = imageSource ? <Image accessibilityLabel={label + ', ' + position} source={imageSource} contentFit="cover"
    style={{ width: '100%', aspectRatio: 316 / 211, borderRadius: 7 }} /> : <Text style={styles.caption} onPress={() => setAttempt(a=>a+1)}>{failed ? 'Photo unavailable. Tap to retry.' : 'Loading photo…'}</Text>;
  if (previewOnly) return photo;
  return <View>
    <Pressable accessibilityRole="button" accessibilityLabel={'Open ' + label + ', ' + position} onPress={() => imageSource && setExpanded(true)}>
      {photo}
    </Pressable>
    {photos.length > 1 && <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
      <IconButton label="Previous photo" icon="Back" onPress={() => step(-1)} />
      <Text accessibilityLiveRegion="polite" style={styles.caption}>{position}</Text>
      <IconButton label="Next photo" icon="Next" onPress={() => step(1)} />
    </View>}
    {expanded && <Modal animationType="fade" onRequestClose={() => setExpanded(false)}>
      <SafeAreaView style={styles.fill} accessibilityViewIsModal>
        <View style={styles.topbar}>
          <IconButton label="Back to response" icon="Back" onPress={() => setExpanded(false)} />
          <Text numberOfLines={1} accessibilityRole="header" style={styles.title}>{label}</Text>
          <View style={styles.side} />
        </View>
        {imageSource ? <Image accessibilityLabel={label + ', ' + position} source={imageSource} contentFit="contain"
          style={{ flex: 1, width: '100%' }} /> : photo}
        {photos.length > 1 && <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          <IconButton label="Previous photo" icon="Back" onPress={() => step(-1)} />
          <Text accessibilityLiveRegion="polite" style={styles.caption}>{position}</Text>
          <IconButton label="Next photo" icon="Next" onPress={() => step(1)} />
        </View>}
      </SafeAreaView>
    </Modal>}
  </View>;
}
