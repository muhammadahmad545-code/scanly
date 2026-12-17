import { useTheme } from '@basalt/core';
import FileText from 'lucide-react-native/icons/file-text';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import type { ImageStyle, StyleProp } from 'react-native';
import { Native } from '../lib/capture';

/** Decrypts a stored page on demand and shows it. */
export function PageImage({ name, style, fit = 'cover' }: { name: string | null; style: StyleProp<ImageStyle>; fit?: 'cover' | 'contain' }) {
  const { colors } = useTheme();
  const [uri, setUri] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setUri(null);
    setFailed(false);
    if (!name) return;
    Native.openPage(name)
      .then((u) => alive && setUri(u))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [name, attempt]);
  // The decrypted copy is wiped whenever the app is left, so an image that has to load again asks for a new one.
  if (uri && !failed) return <Image source={{ uri }} style={style} resizeMode={fit} accessibilityIgnoresInvertColors onError={() => (attempt < 3 ? setAttempt(attempt + 1) : setFailed(true))} />;
  return (
    <View style={[{ alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised }, style as object]}>
      {name && !failed ? <ActivityIndicator color={colors.accent} /> : <FileText size={22} color={colors.textFaint} />}
    </View>
  );
}
