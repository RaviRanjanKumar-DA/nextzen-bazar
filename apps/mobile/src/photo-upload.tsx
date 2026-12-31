import { MAX_IMAGE_BYTES } from '@nextzen/shared';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useI18n } from './i18n';
import type { useAction } from './load';
import { Row } from './bits';
import { Button } from './ui';

const MAX_SIDE = 1200;

/**
 * Phone photos are 3–10 MB. Saves them again at most 1200 px wide as JPEG (~150 KB), which also
 * removes hidden data such as the GPS position of the seller's home.
 */
async function smallPhoto(a: ImagePicker.ImagePickerAsset): Promise<Blob> {
  const m = ImageManipulator.manipulate(a.uri);
  if (Math.max(a.width, a.height) > MAX_SIDE)
    m.resize(a.width >= a.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  const file = await (
    await m.renderAsync()
  ).saveAsync({
    compress: 0.85,
    format: SaveFormat.JPEG,
  });
  const blob = await (await fetch(file.uri)).blob();
  if (blob.size > MAX_IMAGE_BYTES) throw new Error('too large');
  // The type of a file on the phone is not always known; it is what was asked for above.
  return blob.type === 'image/jpeg' ? blob : blob.slice(0, blob.size, 'image/jpeg');
}

/** Two buttons: camera, or a photo from the phone. */
export function PhotoButtons({
  act,
  front,
  onPhoto,
}: {
  act: ReturnType<typeof useAction>;
  front?: boolean; // a photo of oneself
  onPhoto: (photo: Blob) => Promise<unknown>;
}) {
  const { t } = useI18n();
  const pick = (camera: boolean) =>
    void act.run(async () => {
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted)
        return act.setError(t('mobile.noCamera'));
      const r = camera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            ...(front ? { cameraType: ImagePicker.CameraType.front } : {}),
          })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      const asset = r.canceled ? null : r.assets[0];
      if (!asset) return;
      const photo = await smallPhoto(asset).catch(() => null);
      if (!photo) return act.setError(t('mobile.badPhoto'));
      await onPhoto(photo);
    });
  return (
    <Row style={{ flexWrap: 'wrap' }}>
      <Button
        small
        variant="outline"
        title={`📷 ${t('mobile.camera')}`}
        busy={act.busy}
        onPress={() => pick(true)}
      />
      <Button
        small
        variant="outline"
        title={`🖼️ ${t('mobile.gallery')}`}
        disabled={act.busy}
        onPress={() => pick(false)}
      />
    </Row>
  );
}
