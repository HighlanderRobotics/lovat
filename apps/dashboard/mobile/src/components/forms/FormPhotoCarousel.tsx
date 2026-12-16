import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image, type ImageSource } from 'expo-image';
import { IconButton, styles } from '../ui';
import { answerPhotos, photoIndex } from '../../features/forms/answer-photos';
import { robotPhoto } from '../../features/competition/robot-photos';

export function FormPhotoCarousel({ answer, event, label, previewOnly = false }: {
  answer: unknown; event?: string; label: string; previewOnly?: boolean;
}) {
  const photos = answerPhotos(answer).flatMap((photo): (ImageSource | number)[] => {
    if (photo.kind === 'remote') return [{ uri: photo.uri }];
    const source = robotPhoto(photo.event ?? event, photo.team);
    return source == null ? [] : [source];
  });
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  if (!photos.length) return <Text style={styles.caption}>No photo</Text>;
  const active = photoIndex(index, 0, photos.length);
  const position = 'Photo ' + (active + 1) + ' of ' + photos.length;
  const step = (direction: number) => setIndex(previous => photoIndex(previous, direction, photos.length));
  const photo = <Image accessibilityLabel={label + ', ' + position} source={photos[active]} contentFit="cover"
    style={{ width: '100%', aspectRatio: 316 / 211, borderRadius: 7 }} />;
  if (previewOnly) return photo;
  return <View>
    <Pressable accessibilityRole="button" accessibilityLabel={'Open ' + label + ', ' + position} onPress={() => setExpanded(true)}>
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
        <Image accessibilityLabel={label + ', ' + position} source={photos[active]} contentFit="contain"
          style={{ flex: 1, width: '100%' }} />
        {photos.length > 1 && <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          <IconButton label="Previous photo" icon="Back" onPress={() => step(-1)} />
          <Text accessibilityLiveRegion="polite" style={styles.caption}>{position}</Text>
          <IconButton label="Next photo" icon="Next" onPress={() => step(1)} />
        </View>}
      </SafeAreaView>
    </Modal>}
  </View>;
}
