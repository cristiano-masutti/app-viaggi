import * as Clipboard from 'expo-clipboard';
import { Link } from 'lucide-react-native';
import React from 'react';
import { Pressable } from 'react-native';

import { sectionLink } from '@/navigation/sectionLinks';
import { palette } from '@/theme/palette';

import { HeaderIconButton } from './ScreenHeader';
import { useToast } from './Toast';

export function CopySectionLink({ path }: { path: string }) {
  const toast = useToast();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Copia link alla sezione"
      onPress={async () => {
        try {
          const copied = await Clipboard.setStringAsync(sectionLink(path));
          toast.show(copied ? 'Link copiato' : 'Impossibile copiare il link');
        } catch {
          toast.show('Impossibile copiare il link');
        }
      }}
    >
      <HeaderIconButton>
        <Link size={18} color={palette.text} />
      </HeaderIconButton>
    </Pressable>
  );
}
