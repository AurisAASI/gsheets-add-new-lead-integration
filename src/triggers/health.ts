export type IntegrationHealthKind =
  | 'inactive'
  | 'armed'
  | 'repaired'
  | 'arm_failed'
  | 'degraded';

export interface IntegrationHealthInput {
  enabled: boolean;
  changePresent: boolean;
  hourlyPresent: boolean;
  repairedNow: boolean;
  armError: string;
}

export interface IntegrationHealthView {
  kind: IntegrationHealthKind;
  topLabel: string;
  detail: string;
}

export function describeIntegrationHealth(
    input: IntegrationHealthInput,
): IntegrationHealthView {
  if (!input.enabled) {
    return {
      kind: 'inactive',
      topLabel: 'Integração inativa',
      detail: 'Configure e clique em Salvar e ativar para começar.',
    };
  }

  if (input.armError && (!input.changePresent || !input.hourlyPresent)) {
    return {
      kind: 'arm_failed',
      topLabel: 'Ativa, falha ao rearmar',
      detail: input.armError,
    };
  }

  if (input.repairedNow && input.changePresent && input.hourlyPresent) {
    return {
      kind: 'repaired',
      topLabel: 'Ativa, monitoramento rearmado agora',
      detail: 'Os gatilhos desta planilha foram recriados. Novas linhas voltam a ser enviadas automaticamente.',
    };
  }

  if (input.changePresent && input.hourlyPresent) {
    return {
      kind: 'armed',
      topLabel: 'Ativa e armada',
      detail: 'Novas linhas serão enviadas automaticamente para o Lead Control.',
    };
  }

  if (input.changePresent && !input.hourlyPresent) {
    return {
      kind: 'degraded',
      topLabel: 'Ativa, passe horário ausente',
      detail: 'O envio imediato está armado, mas a rede de segurança de hora em hora precisa ser rearmada.',
    };
  }

  return {
    kind: 'arm_failed',
    topLabel: 'Ativa, monitoramento caiu',
    detail: input.armError ||
      'Os gatilhos desta planilha não estão presentes. Abra o painel ou clique em Salvar e ativar.',
  };
}
