export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '14.18';
  };
  public: {
    Tables: {
      billing_settings: {
        Row: {
          bank: string;
          beneficiary: string;
          clabe: string;
          id: boolean;
          price: number;
          updated_at: string;
          whatsapp: string;
        };
        ComputedFields: never;
        Insert: {
          bank?: string;
          beneficiary?: string;
          clabe?: string;
          id?: boolean;
          price: number;
          updated_at?: string;
          whatsapp?: string;
        };
        Update: {
          bank?: string;
          beneficiary?: string;
          clabe?: string;
          id?: boolean;
          price?: number;
          updated_at?: string;
          whatsapp?: string;
        };
        Relationships: [];
      };
      branches: {
        Row: {
          address: string | null;
          city: string | null;
          client_id: string;
          company_id: string;
          contact_email: string | null;
          contact_name: string | null;
          contact_phone: string | null;
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          search_text: string | null;
          state: string | null;
          technician_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          city?: string | null;
          client_id: string;
          company_id: string;
          contact_email?: string | null;
          contact_name?: string | null;
          contact_phone?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          search_text?: never;
          state?: string | null;
          technician_id: string;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          city?: string | null;
          client_id?: string;
          company_id?: string;
          contact_email?: string | null;
          contact_name?: string | null;
          contact_phone?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          search_text?: never;
          state?: string | null;
          technician_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'branches_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'branches_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'branches_technician_id_fkey';
            columns: ['technician_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      clients: {
        Row: {
          company_id: string;
          contact_email: string | null;
          contact_name: string | null;
          contact_phone: string | null;
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          notes: string | null;
          search_text: string | null;
          tax_id: string | null;
          technician_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          contact_email?: string | null;
          contact_name?: string | null;
          contact_phone?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          notes?: string | null;
          search_text?: never;
          tax_id?: string | null;
          technician_id: string;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          contact_email?: string | null;
          contact_name?: string | null;
          contact_phone?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          notes?: string | null;
          search_text?: never;
          tax_id?: string | null;
          technician_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'clients_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'clients_technician_id_fkey';
            columns: ['technician_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      companies: {
        Row: {
          contact_email: string | null;
          contact_phone: string | null;
          created_at: string;
          id: string;
          is_active: boolean;
          logo_path: string | null;
          name: string;
          search_text: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          contact_email?: string | null;
          contact_phone?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          logo_path?: string | null;
          name: string;
          search_text?: never;
          updated_at?: string;
        };
        Update: {
          contact_email?: string | null;
          contact_phone?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          logo_path?: string | null;
          name?: string;
          search_text?: never;
          updated_at?: string;
        };
        Relationships: [];
      };
      company_prices: {
        Row: {
          company_id: string;
          created_at: string;
          price: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          price: number;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          price?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'company_prices_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: true;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
        ];
      };
      feedback_messages: {
        Row: {
          app_version: string;
          created_at: string;
          id: string;
          kind: Database['public']['Enums']['feedback_kind'];
          message: string;
          os_version: string;
          photo_paths: string[];
          screen: string;
          technician_id: string;
          written_at: string;
        };
        ComputedFields: never;
        Insert: {
          app_version: string;
          created_at?: string;
          id: string;
          kind: Database['public']['Enums']['feedback_kind'];
          message: string;
          os_version: string;
          photo_paths?: string[];
          screen: string;
          technician_id: string;
          written_at: string;
        };
        Update: {
          app_version?: string;
          created_at?: string;
          id?: string;
          kind?: Database['public']['Enums']['feedback_kind'];
          message?: string;
          os_version?: string;
          photo_paths?: string[];
          screen?: string;
          technician_id?: string;
          written_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'feedback_messages_technician_id_fkey';
            columns: ['technician_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          city: string | null;
          company_id: string | null;
          created_at: string;
          email: string | null;
          full_name: string;
          id: string;
          is_active: boolean;
          last_sign_in_at: string | null;
          logo_path: string | null;
          phone: string | null;
          role: Database['public']['Enums']['user_role'];
          search_text: string | null;
          signature_path: string | null;
          state: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          city?: string | null;
          company_id?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id: string;
          is_active?: boolean;
          last_sign_in_at?: string | null;
          logo_path?: string | null;
          phone?: string | null;
          role?: Database['public']['Enums']['user_role'];
          search_text?: never;
          signature_path?: string | null;
          state?: string | null;
          updated_at?: string;
        };
        Update: {
          city?: string | null;
          company_id?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          last_sign_in_at?: string | null;
          logo_path?: string | null;
          phone?: string | null;
          role?: Database['public']['Enums']['user_role'];
          search_text?: never;
          signature_path?: string | null;
          state?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profiles_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
        ];
      };
      report_deliveries: {
        Row: {
          attempts: number;
          copies: string[];
          created_at: string;
          last_attempt_at: string;
          last_error: string | null;
          message_id: string | null;
          recipients: string[];
          report_id: string;
          sent_at: string | null;
          status: Database['public']['Enums']['report_delivery_status'];
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          copies?: string[];
          created_at?: string;
          last_attempt_at?: string;
          last_error?: string | null;
          message_id?: string | null;
          recipients?: string[];
          report_id: string;
          sent_at?: string | null;
          status?: Database['public']['Enums']['report_delivery_status'];
        };
        Update: {
          attempts?: number;
          copies?: string[];
          created_at?: string;
          last_attempt_at?: string;
          last_error?: string | null;
          message_id?: string | null;
          recipients?: string[];
          report_id?: string;
          sent_at?: string | null;
          status?: Database['public']['Enums']['report_delivery_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'report_deliveries_report_id_fkey';
            columns: ['report_id'];
            isOneToOne: true;
            referencedRelation: 'reports';
            referencedColumns: ['id'];
          },
        ];
      };
      reports: {
        Row: {
          answers: NonNullable<Json>;
          branch_id: string;
          client_id: string;
          company_id: string;
          created_at: string;
          folio: number;
          form_code: string;
          form_version: number;
          id: string;
          sent_at: string;
          service_form_id: number;
          service_package_id: string | null;
          signed_at: string;
          snapshot: NonNullable<Json>;
          started_at: string;
          supervisor_name: string;
          supervisor_signature_path: string;
          system_id: string | null;
          technician_id: string;
          technician_name: string;
          technician_signature_path: string;
        };
        ComputedFields: never;
        Insert: {
          answers: NonNullable<Json>;
          branch_id: string;
          client_id: string;
          company_id?: string;
          created_at?: string;
          folio?: never;
          form_code: string;
          form_version: number;
          id: string;
          sent_at?: string;
          service_form_id: number;
          service_package_id?: string | null;
          signed_at: string;
          snapshot: NonNullable<Json>;
          started_at: string;
          supervisor_name: string;
          supervisor_signature_path: string;
          system_id?: string | null;
          technician_id: string;
          technician_name?: string;
          technician_signature_path: string;
        };
        Update: {
          answers?: NonNullable<Json>;
          branch_id?: string;
          client_id?: string;
          company_id?: string;
          created_at?: string;
          folio?: never;
          form_code?: string;
          form_version?: number;
          id?: string;
          sent_at?: string;
          service_form_id?: number;
          service_package_id?: string | null;
          signed_at?: string;
          snapshot?: NonNullable<Json>;
          started_at?: string;
          supervisor_name?: string;
          supervisor_signature_path?: string;
          system_id?: string | null;
          technician_id?: string;
          technician_name?: string;
          technician_signature_path?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reports_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_service_form_id_fkey';
            columns: ['service_form_id'];
            isOneToOne: false;
            referencedRelation: 'service_forms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_service_package_id_fkey';
            columns: ['service_package_id'];
            isOneToOne: false;
            referencedRelation: 'service_packages';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_system_id_fkey';
            columns: ['system_id'];
            isOneToOne: false;
            referencedRelation: 'systems';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_technician_id_fkey';
            columns: ['technician_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      service_forms: {
        Row: {
          code: string;
          created_at: string;
          icon_path: string | null;
          id: number;
          is_active: boolean;
          name: string;
          search_text: string | null;
          subtitle: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          icon_path?: string | null;
          id?: never;
          is_active?: boolean;
          name: string;
          search_text?: never;
          subtitle?: string | null;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          icon_path?: string | null;
          id?: never;
          is_active?: boolean;
          name?: string;
          search_text?: never;
          subtitle?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      service_package_forms: {
        Row: {
          company_id: string;
          created_at: string;
          id: string;
          package_id: string;
          service_form_id: number;
          system_id: string | null;
          technician_id: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          id?: string;
          package_id: string;
          service_form_id: number;
          system_id?: string | null;
          technician_id: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          id?: string;
          package_id?: string;
          service_form_id?: number;
          system_id?: string | null;
          technician_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'service_package_forms_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'service_package_forms_package_id_fkey';
            columns: ['package_id'];
            isOneToOne: false;
            referencedRelation: 'service_packages';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'service_package_forms_service_form_id_fkey';
            columns: ['service_form_id'];
            isOneToOne: false;
            referencedRelation: 'service_forms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'service_package_forms_system_id_fkey';
            columns: ['system_id'];
            isOneToOne: false;
            referencedRelation: 'systems';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'service_package_forms_technician_id_fkey';
            columns: ['technician_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      service_packages: {
        Row: {
          branch_id: string;
          company_id: string;
          created_at: string;
          frequency: Database['public']['Enums']['service_frequency'];
          id: string;
          is_active: boolean;
          technician_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          company_id: string;
          created_at?: string;
          frequency: Database['public']['Enums']['service_frequency'];
          id?: string;
          is_active?: boolean;
          technician_id: string;
          updated_at?: string;
        };
        Update: {
          branch_id?: string;
          company_id?: string;
          created_at?: string;
          frequency?: Database['public']['Enums']['service_frequency'];
          id?: string;
          is_active?: boolean;
          technician_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'service_packages_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'service_packages_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'service_packages_technician_id_fkey';
            columns: ['technician_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      subscription_payments: {
        Row: {
          amount: number;
          company_id: string;
          covers_from: string;
          covers_until: string;
          created_at: string;
          id: string;
          paid_on: string;
          recorded_by: string | null;
          technician_id: string | null;
          tracking_key: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          company_id: string;
          covers_from: string;
          covers_until: string;
          created_at?: string;
          id?: string;
          paid_on: string;
          recorded_by?: string | null;
          technician_id?: string | null;
          tracking_key?: string | null;
        };
        Update: {
          amount?: number;
          company_id?: string;
          covers_from?: string;
          covers_until?: string;
          created_at?: string;
          id?: string;
          paid_on?: string;
          recorded_by?: string | null;
          technician_id?: string | null;
          tracking_key?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'subscription_payments_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'subscription_payments_recorded_by_fkey';
            columns: ['recorded_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'subscription_payments_technician_id_fkey';
            columns: ['technician_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      subscriptions: {
        Row: {
          company_id: string;
          created_at: string;
          deactivated_at: string | null;
          deactivated_technicians: string[];
          notice: Database['public']['Enums']['subscription_notice'] | null;
          paid_until: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          deactivated_at?: string | null;
          deactivated_technicians?: string[];
          notice?: Database['public']['Enums']['subscription_notice'] | null;
          paid_until: string;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          deactivated_at?: string | null;
          deactivated_technicians?: string[];
          notice?: Database['public']['Enums']['subscription_notice'] | null;
          paid_until?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'subscriptions_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: true;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
        ];
      };
      systems: {
        Row: {
          branch_id: string;
          company_id: string;
          created_at: string;
          id: string;
          is_active: boolean;
          location: string | null;
          name: string;
          notes: string | null;
          search_text: string | null;
          system_type: Database['public']['Enums']['system_type'];
          technician_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          company_id: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          location?: string | null;
          name: string;
          notes?: string | null;
          search_text?: never;
          system_type: Database['public']['Enums']['system_type'];
          technician_id: string;
          updated_at?: string;
        };
        Update: {
          branch_id?: string;
          company_id?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          location?: string | null;
          name?: string;
          notes?: string | null;
          search_text?: never;
          system_type?: Database['public']['Enums']['system_type'];
          technician_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'systems_branch_id_fkey';
            columns: ['branch_id'];
            isOneToOne: false;
            referencedRelation: 'branches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'systems_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'systems_technician_id_fkey';
            columns: ['technician_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_diagnostics: { Args: Record<PropertyKey, never>; Returns: Json };
      claim_report_delivery: {
        Args: { resend?: boolean; target_report: string };
        Returns: {
          attempt: number;
          outcome: string;
        }[];
      };
      finish_report_delivery: {
        Args: {
          attempt_number: number;
          copied_to: string[];
          failure: string;
          provider_message_id: string;
          sent_to: string[];
          target_report: string;
        };
        Returns: undefined;
      };
      record_subscription_payment: {
        Args: {
          admin_id: string;
          expected_paid_until: string;
          payment_amount: number;
          payment_date: string;
          payment_tracking_key: string;
          target_company: string;
          year_from: string;
          year_until: string;
        };
        Returns: Json;
      };
    };
    Enums: {
      feedback_kind: 'bug' | 'idea';
      report_delivery_status: 'sending' | 'sent' | 'failed';
      service_frequency: 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual';
      subscription_notice: 'due_30' | 'due_7' | 'expired' | 'deactivated';
      system_type:
        | 'sprinkler'
        | 'hydrant'
        | 'fire_pump'
        | 'fire_extinguisher'
        | 'fire_alarm'
        | 'kitchen_suppression'
        | 'clean_agent'
        | 'other';
      user_role: 'technician' | 'admin';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      feedback_kind: ['bug', 'idea'],
      report_delivery_status: ['sending', 'sent', 'failed'],
      service_frequency: ['weekly', 'monthly', 'quarterly', 'semiannual', 'annual'],
      subscription_notice: ['due_30', 'due_7', 'expired', 'deactivated'],
      system_type: [
        'sprinkler',
        'hydrant',
        'fire_pump',
        'fire_extinguisher',
        'fire_alarm',
        'kitchen_suppression',
        'clean_agent',
        'other',
      ],
      user_role: ['technician', 'admin'],
    },
  },
} as const;
