import { Chip, Text, TextField, useTheme } from '@basalt/core';
import React from 'react';
import { View } from 'react-native';

const COMMON = ['PKR', 'USD', 'AED', 'SAR', 'EUR', 'GBP'];

/** The total and its currency, so a figure that was misread can be corrected. */
export function TotalFields({ total, currency, onTotal, onCurrency }: { total: string; currency: string; onTotal: (v: string) => void; onCurrency: (v: string) => void }) {
  const { spacing } = useTheme();
  const choices = currency && !COMMON.includes(currency) ? [currency, ...COMMON] : COMMON;
  return (
    <View style={{ gap: spacing.sm }}>
      <TextField label="Total" value={total} onChangeText={onTotal} keyboardType="decimal-pad" maxLength={16} placeholder="No total" />
      {total.trim() ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, alignItems: 'center' }}>
          <Text variant="caption" color="textMuted">
            Currency
          </Text>
          {choices.map((c) => (
            <Chip key={c} label={c} selected={currency === c} onPress={() => onCurrency(currency === c ? '' : c)} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
