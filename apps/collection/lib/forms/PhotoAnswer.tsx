import React from "react";
import { Image, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import Button from "../components/Button";
import BodyMedium from "../components/text/BodyMedium";

export function PhotoAnswer({
  photos,
  limit,
  change,
}: {
  photos: string[];
  limit: number;
  change: (value: string[]) => void;
}) {
  async function choose(camera: boolean) {
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted)
      throw new Error("Camera access is required to take photos.");
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["images"],
      allowsEditing: true,
      quality: 0.45,
      base64: true,
    };
    const result = camera
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled) return;
    const encoded = result.assets[0]?.base64;
    if (!encoded || encoded.length > 899000)
      throw new Error(
        "Photo is too large. Crop it further and try again (maximum 675 KB).",
      );
    change([...photos, "data:image/jpeg;base64," + encoded]);
  }
  return (
    <View style={{ gap: 8 }}>
      <BodyMedium>
        {photos.length} / {limit} photos
      </BodyMedium>
      {photos.map((photo, index) => (
        <View key={index} style={{ gap: 4 }}>
          <Image
            source={{ uri: photo }}
            style={{ width: "100%", height: 160 }}
            resizeMode="contain"
            accessibilityLabel={"Photo " + (index + 1)}
          />
          <Button
            filled={false}
            onPress={() => change(photos.filter((_, i) => i !== index))}
          >
            Remove photo
          </Button>
        </View>
      ))}
      <Button disabled={photos.length >= limit} onPress={() => choose(true)}>
        Take photo
      </Button>
      <Button disabled={photos.length >= limit} onPress={() => choose(false)}>
        Choose photo
      </Button>
    </View>
  );
}
