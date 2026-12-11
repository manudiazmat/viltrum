import { router } from 'expo-router';
import { Camera, ImagePlus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { createProfile, deleteAccount, pickAndUploadAvatar, removeAvatar, updateProfile } from '../../services/social/api';
import { stopLiveUpdates, useSocial } from '../../state/social';
import { useApp } from '../../state/app';
import { Avatar } from '../../ui/Avatar';
import { Screen, StackHeader } from '../../ui/layout';
import { Button, Card, Field, Row, SectionHeader, Spacer, T } from '../../ui/primitives';
import { useTheme } from '../../ui/theme/ThemeProvider';
import { space } from '../../ui/theme/tokens';

export default function SocialProfile() {
  const { c } = useTheme();
  const me = useSocial((s) => s.me);
  const setMe = useSocial((s) => s.setMe);
  const localName = useApp((s) => s.profile?.name ?? '');
  const creating = !me;
  const [name, setName] = useState(me?.displayName ?? localName);
  const [busy, setBusy] = useState<null | 'save' | 'photo' | 'delete'>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const save = async () => {
    const n = name.trim();
    if (!n) return setError('Escribe un nombre.');
    if (n.length > 40) return setError('Máximo 40 caracteres.');
    setBusy('save');
    setError(null);
    try {
      const p = creating ? await createProfile(n) : await updateProfile({ displayName: n });
      setMe(p);
      // After creating, stay here so the photo can be added right away.
      if (creating) setNotice('Perfil creado. Ahora puedes poner tu foto.');
      else router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const photo = async (source: 'camera' | 'library') => {
    if (!me) return;
    setBusy('photo');
    setError(null);
    try {
      const path = await pickAndUploadAvatar(source, me.avatarPath);
      if (path) setMe({ ...me, avatarPath: path });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const dropPhoto = async () => {
    if (!me?.avatarPath) return;
    setBusy('photo');
    try {
      await removeAvatar(me.avatarPath);
      setMe({ ...me, avatarPath: null });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      'Borrar mi perfil social',
      'Se borran del servidor tu perfil, tu foto, tus amistades, tus chats directos y tus días de racha. Tus entrenamientos de este dispositivo no se tocan. No se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Borrar',
          style: 'destructive',
          onPress: async () => {
            setBusy('delete');
            try {
              stopLiveUpdates();
              await deleteAccount(me?.avatarPath ?? null);
              // The server rows went with the account; forget the connector on this device too.
              await useApp.getState().updateSetting('claudeConnector', false);
              setMe(null);
              router.back();
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
            } finally {
              setBusy(null);
            }
          },
        },
      ],
    );
  };

  return (
    <Screen header={<StackHeader title={creating ? 'Crear perfil' : 'Mi perfil'} />}>
      <View style={{ alignItems: 'center', gap: space.md, marginBottom: space.xl }}>
        <Avatar name={name || '?'} path={me?.avatarPath} size={112} />
        {me ? (
          <Row gap={space.xs}>
            {Platform.OS !== 'web' ? <Button label="Cámara" variant="quiet" icon={<Camera size={18} color={c.ink} />} onPress={() => photo('camera')} disabled={!!busy} /> : null}
            <Button label={me.avatarPath ? 'Cambiar foto' : 'Elegir foto'} variant="quiet" icon={<ImagePlus size={18} color={c.ink} />} onPress={() => photo('library')} loading={busy === 'photo'} disabled={!!busy && busy !== 'photo'} />
          </Row>
        ) : (
          <T v="meta" tone="muted" center>
            Después de crearlo podrás poner tu foto.
          </T>
        )}
        {notice ? (
          <T v="label" tone="accent" center>
            {notice}
          </T>
        ) : null}
        {me?.avatarPath ? <Button label="Quitar foto" variant="ghost" onPress={dropPhoto} disabled={!!busy} /> : null}
      </View>

      <Card style={{ gap: space.md }}>
        <Field label="Nombre que verán tus amigos" value={name} onChangeText={setName} maxLength={40} autoCapitalize="words" returnKeyType="done" onSubmitEditing={save} error={error} />
        <Button label={creating ? 'Crear perfil' : notice ? 'Listo' : 'Guardar'} onPress={save} loading={busy === 'save'} disabled={!!busy && busy !== 'save'} />
        {creating ? (
          <T v="meta" tone="muted">
            No hace falta correo ni contraseña: el perfil queda ligado a este dispositivo. Si borras la app o cambias de iPhone, empezarás con un perfil nuevo.
          </T>
        ) : null}
      </Card>

      {me ? (
        <>
          <Spacer h={space.xl} />
          <SectionHeader title="Qué ven tus amigos" />
          <Card style={{ gap: space.xs }}>
            <T v="body" tone="ink2">
              Tu nombre, tu foto y qué días entrenaste o descansaste (para las rachas). Nada más de tus entrenamientos sale del dispositivo: ni series, ni pesos, ni rutas, ni medidas.
            </T>
            <T v="meta" tone="muted">
              La foto se guarda en el servidor con un enlace difícil de adivinar; cualquiera que tenga ese enlace podría verla.
            </T>
          </Card>

          <Spacer h={space.xl} />
          <Button label="Borrar mi perfil social" variant="danger" icon={<Trash2 size={18} color={c.danger} />} onPress={confirmDelete} loading={busy === 'delete'} disabled={!!busy && busy !== 'delete'} style={{ alignSelf: 'center' }} />
        </>
      ) : null}
    </Screen>
  );
}
