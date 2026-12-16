import { View } from 'react-native';
import { TextField } from '@/components/text-field';
import { copyProfileSignature } from '@/forms/signature-files';
import { SignaturePad } from '@/forms/signature-pad';

export type SignaturesValue = {
  supervisorName: string;
  supervisorSignature: string | null;
  technicianSignature: string | null;
};

export type SignaturesErrors = Partial<Record<keyof SignaturesValue, string>>;

export function validateSignatures(value: SignaturesValue): SignaturesErrors {
  return {
    supervisorName: value.supervisorName.trim()
      ? undefined
      : 'Ingresa el nombre del supervisor/cliente.',
    supervisorSignature: value.supervisorSignature
      ? undefined
      : 'Falta la firma del supervisor/cliente.',
    technicianSignature: value.technicianSignature ? undefined : 'Falta la firma del técnico.',
  };
}

export function createSignatures(profileSignaturePath: string | null): SignaturesValue {
  return {
    supervisorName: '',
    supervisorSignature: null,
    technicianSignature: profileSignaturePath ? copyProfileSignature(profileSignaturePath) : null,
  };
}

type SignaturesBlockProps = {
  value: SignaturesValue;
  onChange?: (value: SignaturesValue) => void;
  errors?: SignaturesErrors;
  onDrawingChange?: (drawing: boolean) => void;
  signaturesLocked?: boolean;
};

const supervisorNameLabel = 'Nombre del supervisor/cliente que revisó el servicio';

export function SignaturesBlock({
  value,
  onChange,
  errors,
  onDrawingChange,
  signaturesLocked = false,
}: SignaturesBlockProps) {
  const nameError = value.supervisorName.trim() ? undefined : errors?.supervisorName;
  const update =
    onChange && ((patch: Partial<SignaturesValue>) => onChange({ ...value, ...patch }));
  const sign = signaturesLocked ? undefined : update;

  return (
    <View className="gap-10">
      <View className="gap-5">
        <TextField
          label={`${supervisorNameLabel} *`}
          accessibilityLabel={supervisorNameLabel}
          placeholder="Escribe el nombre completo"
          autoCapitalize="words"
          surface="canvas"
          value={value.supervisorName}
          editable={Boolean(update)}
          onChangeText={(supervisorName) => update?.({ supervisorName })}
          error={nameError}
        />
        <SignaturePad
          label="Firma del supervisor/cliente"
          value={value.supervisorSignature}
          onChange={sign && ((supervisorSignature) => sign({ supervisorSignature }))}
          error={errors?.supervisorSignature}
          onDrawingChange={onDrawingChange}
        />
      </View>
      <SignaturePad
        label="Firma del técnico"
        value={value.technicianSignature}
        onChange={sign && ((technicianSignature) => sign({ technicianSignature }))}
        error={errors?.technicianSignature}
        onDrawingChange={onDrawingChange}
      />
    </View>
  );
}
