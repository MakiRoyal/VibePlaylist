import React from 'react';
import { Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import MaskedView from '@react-native-masked-view/masked-view';

/**
 * Renders text with a gradient fill using MaskedView.
 * Falls back to plain colored text if MaskedView is unavailable.
 */
export default function GradientText({ text, colors, style }) {
  try {
    return (
      <MaskedView maskElement={<Text style={style}>{text}</Text>}>
        <LinearGradient
          colors={colors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
        >
          <Text style={[style, { opacity: 0 }]}>{text}</Text>
        </LinearGradient>
      </MaskedView>
    );
  } catch {
    return <Text style={[style, { color: colors[0] }]}>{text}</Text>;
  }
}
