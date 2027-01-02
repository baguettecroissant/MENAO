export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      account_erasures: {
        Row: {
          chantiers_kept: number;
          due_at: string | null;
          erased_at: string;
          erased_by: string | null;
          id: string;
          requested_at: string;
          ticket_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          chantiers_kept?: number;
          due_at?: string | null;
          erased_at?: string;
          erased_by?: string | null;
          id?: string;
          requested_at: string;
          ticket_id?: string | null;
        };
        Update: {
          chantiers_kept?: number;
          due_at?: string | null;
          erased_at?: string;
          erased_by?: string | null;
          id?: string;
          requested_at?: string;
          ticket_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "account_erasures_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      accountant_exports: {
        Row: {
          artisan_id: string;
          created_at: string;
          error: string | null;
          expenses_count: number | null;
          id: string;
          invoices_count: number | null;
          kind: Database["public"]["Enums"]["accountant_export_kind"];
          period_end: string;
          period_start: string;
          recipient: string;
          status: Database["public"]["Enums"]["accountant_export_status"];
          storage_path: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          error?: string | null;
          expenses_count?: number | null;
          id?: string;
          invoices_count?: number | null;
          kind: Database["public"]["Enums"]["accountant_export_kind"];
          period_end: string;
          period_start: string;
          recipient: string;
          status: Database["public"]["Enums"]["accountant_export_status"];
          storage_path?: string | null;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          error?: string | null;
          expenses_count?: number | null;
          id?: string;
          invoices_count?: number | null;
          kind?: Database["public"]["Enums"]["accountant_export_kind"];
          period_end?: string;
          period_start?: string;
          recipient?: string;
          status?: Database["public"]["Enums"]["accountant_export_status"];
          storage_path?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "accountant_exports_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      accountant_settings: {
        Row: {
          artisan_id: string;
          created_at: string;
          email: string;
          enabled: boolean;
          include_expenses: boolean;
          include_invoices: boolean;
          period: Database["public"]["Enums"]["accountant_period"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          email: string;
          enabled?: boolean;
          include_expenses?: boolean;
          include_invoices?: boolean;
          period?: Database["public"]["Enums"]["accountant_period"];
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          email?: string;
          enabled?: boolean;
          include_expenses?: boolean;
          include_invoices?: boolean;
          period?: Database["public"]["Enums"]["accountant_period"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "accountant_settings_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      acquisition_code_attributions: {
        Row: {
          artisan_id: string;
          code_id: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          code_id: string;
          created_at?: string;
        };
        Update: {
          artisan_id?: string;
          code_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "acquisition_code_attributions_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "acquisition_code_attributions_code_id_fkey";
            columns: ["code_id"];
            isOneToOne: false;
            referencedRelation: "acquisition_codes";
            referencedColumns: ["id"];
          },
        ];
      };
      acquisition_codes: {
        Row: {
          active: boolean;
          canal: Database["public"]["Enums"]["acquisition_channel"];
          code: string;
          created_at: string;
          id: string;
          libelle: string;
          member_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          canal: Database["public"]["Enums"]["acquisition_channel"];
          code: string;
          created_at?: string;
          id?: string;
          libelle: string;
          member_id?: string | null;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          canal?: Database["public"]["Enums"]["acquisition_channel"];
          code?: string;
          created_at?: string;
          id?: string;
          libelle?: string;
          member_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "acquisition_codes_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "launch_members";
            referencedColumns: ["id"];
          },
        ];
      };
      ad_campaign_attributions: {
        Row: {
          campaign_id: string;
          created_at: string;
          project_id: string;
        };
        ComputedFields: never;
        Insert: {
          campaign_id: string;
          created_at?: string;
          project_id: string;
        };
        Update: {
          campaign_id?: string;
          created_at?: string;
          project_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ad_campaign_attributions_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "ad_campaigns";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ad_campaign_attributions_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: true;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      ad_campaign_days: {
        Row: {
          campaign_id: string;
          clics: number | null;
          depense: number;
          jour: string;
          source: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          campaign_id: string;
          clics?: number | null;
          depense: number;
          jour: string;
          source?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          campaign_id?: string;
          clics?: number | null;
          depense?: number;
          jour?: string;
          source?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ad_campaign_days_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "ad_campaigns";
            referencedColumns: ["id"];
          },
        ];
      };
      ad_campaigns: {
        Row: {
          budget_jour: number;
          canal: Database["public"]["Enums"]["acquisition_channel"];
          code: string;
          created_at: string;
          created_by: string | null;
          id: string;
          lien: string | null;
          nom: string;
          notes: string | null;
          regie_id: string | null;
          secteur: number;
          statut: string;
          trade_code: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          budget_jour?: number;
          canal: Database["public"]["Enums"]["acquisition_channel"];
          code: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          lien?: string | null;
          nom: string;
          notes?: string | null;
          regie_id?: string | null;
          secteur: number;
          statut?: string;
          trade_code: string;
          updated_at?: string;
        };
        Update: {
          budget_jour?: number;
          canal?: Database["public"]["Enums"]["acquisition_channel"];
          code?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          lien?: string | null;
          nom?: string;
          notes?: string | null;
          regie_id?: string | null;
          secteur?: number;
          statut?: string;
          trade_code?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ad_campaigns_trade_code_fkey";
            columns: ["trade_code"];
            isOneToOne: false;
            referencedRelation: "trades";
            referencedColumns: ["code"];
          },
        ];
      };
      ad_sync_state: {
        Row: {
          campagnes: number;
          erreur: string | null;
          jours: number;
          non_reliees: NonNullable<Json>;
          regie: string;
          releve_le: string | null;
          statut: string;
          tente_le: string;
        };
        ComputedFields: never;
        Insert: {
          campagnes?: number;
          erreur?: string | null;
          jours?: number;
          non_reliees?: NonNullable<Json>;
          regie: string;
          releve_le?: string | null;
          statut: string;
          tente_le?: string;
        };
        Update: {
          campagnes?: number;
          erreur?: string | null;
          jours?: number;
          non_reliees?: NonNullable<Json>;
          regie?: string;
          releve_le?: string | null;
          statut?: string;
          tente_le?: string;
        };
        Relationships: [];
      };
      ai_runs: {
        Row: {
          audio_seconds: number | null;
          confidence: number | null;
          created_at: string;
          function_name: string;
          id: string;
          input_tokens: number | null;
          latency_ms: number;
          model: string;
          outcome: string;
          output_tokens: number | null;
          project_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          audio_seconds?: number | null;
          confidence?: number | null;
          created_at?: string;
          function_name: string;
          id?: string;
          input_tokens?: number | null;
          latency_ms: number;
          model: string;
          outcome: string;
          output_tokens?: number | null;
          project_id?: string | null;
        };
        Update: {
          audio_seconds?: number | null;
          confidence?: number | null;
          created_at?: string;
          function_name?: string;
          id?: string;
          input_tokens?: number | null;
          latency_ms?: number;
          model?: string;
          outcome?: string;
          output_tokens?: number | null;
          project_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ai_runs_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      ape_codes_btp: {
        Row: {
          code_prefix: string;
          created_at: string;
          id: string;
          label: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code_prefix: string;
          created_at?: string;
          id?: string;
          label: string;
          updated_at?: string;
        };
        Update: {
          code_prefix?: string;
          created_at?: string;
          id?: string;
          label?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      appointment_confirmation_links: {
        Row: {
          appointment_id: string;
          created_at: string;
          expires_at: string;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          appointment_id: string;
          created_at?: string;
          expires_at: string;
          token_hash: string;
        };
        Update: {
          appointment_id?: string;
          created_at?: string;
          expires_at?: string;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "appointment_confirmation_links_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: true;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
        ];
      };
      appointment_proposals: {
        Row: {
          artisan_id: string;
          chosen_at: string | null;
          chosen_slot: string | null;
          created_at: string;
          id: string;
          message: string | null;
          particulier_id: string;
          request_id: string;
          slots: string[];
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          chosen_at?: string | null;
          chosen_slot?: string | null;
          created_at?: string;
          id?: string;
          message?: string | null;
          particulier_id: string;
          request_id: string;
          slots: string[];
          status?: string;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          chosen_at?: string | null;
          chosen_slot?: string | null;
          created_at?: string;
          id?: string;
          message?: string | null;
          particulier_id?: string;
          request_id?: string;
          slots?: string[];
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "appointment_proposals_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointment_proposals_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      appointments: {
        Row: {
          artisan_notes: string | null;
          chantier_id: string;
          client_confirmation: string | null;
          client_confirmed_at: string | null;
          created_at: string;
          duration_minutes: number;
          id: string;
          reminder_sent_at: string | null;
          starts_at: string;
          status: Database["public"]["Enums"]["appointment_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_notes?: string | null;
          chantier_id: string;
          client_confirmation?: string | null;
          client_confirmed_at?: string | null;
          created_at?: string;
          duration_minutes?: number;
          id?: string;
          reminder_sent_at?: string | null;
          starts_at: string;
          status?: Database["public"]["Enums"]["appointment_status"];
          updated_at?: string;
        };
        Update: {
          artisan_notes?: string | null;
          chantier_id?: string;
          client_confirmation?: string | null;
          client_confirmed_at?: string | null;
          created_at?: string;
          duration_minutes?: number;
          id?: string;
          reminder_sent_at?: string | null;
          starts_at?: string;
          status?: Database["public"]["Enums"]["appointment_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "appointments_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      archived_invoices: {
        Row: {
          artisan_id: string;
          client_id: string | null;
          client_name: string | null;
          created_at: string;
          id: string;
          import_id: string;
          issued_on: string | null;
          kind: string;
          numero: string | null;
          path: string;
          title: string | null;
          total_ttc_cents: number | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          client_id?: string | null;
          client_name?: string | null;
          created_at?: string;
          id?: string;
          import_id: string;
          issued_on?: string | null;
          kind: string;
          numero?: string | null;
          path: string;
          title?: string | null;
          total_ttc_cents?: number | null;
        };
        Update: {
          artisan_id?: string;
          client_id?: string | null;
          client_name?: string | null;
          created_at?: string;
          id?: string;
          import_id?: string;
          issued_on?: string | null;
          kind?: string;
          numero?: string | null;
          path?: string;
          title?: string | null;
          total_ttc_cents?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "archived_invoices_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "archived_invoices_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "archived_invoices_import_id_fkey";
            columns: ["import_id"];
            isOneToOne: false;
            referencedRelation: "data_imports";
            referencedColumns: ["id"];
          },
        ];
      };
      area_alerts: {
        Row: {
          commune: string;
          created_at: string;
          departement: string;
          email: string;
        };
        ComputedFields: never;
        Insert: {
          commune: string;
          created_at?: string;
          departement: string;
          email: string;
        };
        Update: {
          commune?: string;
          created_at?: string;
          departement?: string;
          email?: string;
        };
        Relationships: [];
      };
      artisan_absences: {
        Row: {
          artisan_id: string;
          created_at: string;
          ends_on: string;
          id: string;
          label: string | null;
          starts_on: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          ends_on: string;
          id?: string;
          label?: string | null;
          starts_on: string;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          ends_on?: string;
          id?: string;
          label?: string | null;
          starts_on?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_absences_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_badges: {
        Row: {
          artisan_id: string;
          badge_code: string;
          seen_at: string | null;
          unlocked_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          badge_code: string;
          seen_at?: string | null;
          unlocked_at?: string;
        };
        Update: {
          artisan_id?: string;
          badge_code?: string;
          seen_at?: string | null;
          unlocked_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_badges_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_badges_badge_code_fkey";
            columns: ["badge_code"];
            isOneToOne: false;
            referencedRelation: "badges";
            referencedColumns: ["code"];
          },
        ];
      };
      artisan_bank_details: {
        Row: {
          artisan_id: string;
          iban: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          iban: string;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          iban?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_bank_details_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_blocked_slots: {
        Row: {
          artisan_id: string;
          created_at: string;
          ends_at: string;
          id: string;
          label: string | null;
          place: string | null;
          repeat_until: string | null;
          skipped_dates: string[];
          starts_at: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          ends_at: string;
          id?: string;
          label?: string | null;
          place?: string | null;
          repeat_until?: string | null;
          skipped_dates?: string[];
          starts_at: string;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          ends_at?: string;
          id?: string;
          label?: string | null;
          place?: string | null;
          repeat_until?: string | null;
          skipped_dates?: string[];
          starts_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_blocked_slots_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_calendar_feeds: {
        Row: {
          artisan_id: string;
          created_at: string;
          id: string;
          last_read_at: string | null;
          token: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          id?: string;
          last_read_at?: string | null;
          token: string;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          id?: string;
          last_read_at?: string | null;
          token?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_calendar_feeds_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_cash: {
        Row: {
          artisan_id: string;
          balance_cents: number;
          balance_on: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          balance_cents: number;
          balance_on?: string;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          balance_cents?: number;
          balance_on?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_cash_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_cash_costs: {
        Row: {
          amount_cents: number;
          artisan_id: string;
          due_on: string;
          id: string;
          label: string;
          position: number;
          rhythm: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          artisan_id: string;
          due_on: string;
          id?: string;
          label: string;
          position: number;
          rhythm: string;
        };
        Update: {
          amount_cents?: number;
          artisan_id?: string;
          due_on?: string;
          id?: string;
          label?: string;
          position?: number;
          rhythm?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_cash_costs_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_charter_acceptances: {
        Row: {
          accepted_at: string;
          artisan_id: string;
          company: string;
          created_at: string;
          engagement_version: string | null;
          id: string;
          rules_count: number;
          signature_path: string;
          signer_ip: unknown;
          signer_name: string;
          siret: string;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string;
          artisan_id: string;
          company: string;
          created_at?: string;
          engagement_version?: string | null;
          id?: string;
          rules_count: number;
          signature_path: string;
          signer_ip?: unknown;
          signer_name: string;
          siret: string;
          version: string;
        };
        Update: {
          accepted_at?: string;
          artisan_id?: string;
          company?: string;
          created_at?: string;
          engagement_version?: string | null;
          id?: string;
          rules_count?: number;
          signature_path?: string;
          signer_ip?: unknown;
          signer_name?: string;
          siret?: string;
          version?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_charter_acceptances_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_documents: {
        Row: {
          artisan_id: string;
          assureur: string | null;
          couverture: string | null;
          covered_trades: string[] | null;
          created_at: string;
          date_emission: string | null;
          date_fin: string | null;
          id: string;
          mime_type: string;
          numero: string | null;
          partage_stripe: boolean;
          piece: string | null;
          refusal_code: string | null;
          refusal_reason: string | null;
          renewal_reminder_days: number | null;
          size_bytes: number;
          source: string;
          status: Database["public"]["Enums"]["document_status"];
          storage_path: string;
          type: Database["public"]["Enums"]["document_type"];
          updated_at: string;
          verified_at: string | null;
          verified_by: string | null;
          verso_mime_type: string | null;
          verso_path: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          assureur?: string | null;
          couverture?: string | null;
          covered_trades?: string[] | null;
          created_at?: string;
          date_emission?: string | null;
          date_fin?: string | null;
          id?: string;
          mime_type: string;
          numero?: string | null;
          partage_stripe?: boolean;
          piece?: string | null;
          refusal_code?: string | null;
          refusal_reason?: string | null;
          renewal_reminder_days?: number | null;
          size_bytes: number;
          source?: string;
          status?: Database["public"]["Enums"]["document_status"];
          storage_path: string;
          type: Database["public"]["Enums"]["document_type"];
          updated_at?: string;
          verified_at?: string | null;
          verified_by?: string | null;
          verso_mime_type?: string | null;
          verso_path?: string | null;
        };
        Update: {
          artisan_id?: string;
          assureur?: string | null;
          couverture?: string | null;
          covered_trades?: string[] | null;
          created_at?: string;
          date_emission?: string | null;
          date_fin?: string | null;
          id?: string;
          mime_type?: string;
          numero?: string | null;
          partage_stripe?: boolean;
          piece?: string | null;
          refusal_code?: string | null;
          refusal_reason?: string | null;
          renewal_reminder_days?: number | null;
          size_bytes?: number;
          source?: string;
          status?: Database["public"]["Enums"]["document_status"];
          storage_path?: string;
          type?: Database["public"]["Enums"]["document_type"];
          updated_at?: string;
          verified_at?: string | null;
          verified_by?: string | null;
          verso_mime_type?: string | null;
          verso_path?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_documents_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_draft_lines: {
        Row: {
          active: boolean;
          artisan_id: string;
          created_at: string;
          designation: string;
          id: string;
          line_type: Database["public"]["Enums"]["quote_line_type"];
          position: number;
          quantity_milli: number;
          unit: Database["public"]["Enums"]["quote_unit"];
          unit_cost_cents: number | null;
          unit_price_ht_cents: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          artisan_id: string;
          created_at?: string;
          designation: string;
          id?: string;
          line_type?: Database["public"]["Enums"]["quote_line_type"];
          position: number;
          quantity_milli?: number;
          unit?: Database["public"]["Enums"]["quote_unit"];
          unit_cost_cents?: number | null;
          unit_price_ht_cents: number;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          artisan_id?: string;
          created_at?: string;
          designation?: string;
          id?: string;
          line_type?: Database["public"]["Enums"]["quote_line_type"];
          position?: number;
          quantity_milli?: number;
          unit?: Database["public"]["Enums"]["quote_unit"];
          unit_cost_cents?: number | null;
          unit_price_ht_cents?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_draft_lines_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_external_busy: {
        Row: {
          artisan_id: string;
          created_at: string;
          ends_at: string;
          id: string;
          starts_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          ends_at: string;
          id?: string;
          starts_at: string;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          ends_at?: string;
          id?: string;
          starts_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_external_busy_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_free_months: {
        Row: {
          applied_at: string | null;
          artisan_id: string;
          created_at: string;
          id: string;
          reason: Database["public"]["Enums"]["free_month_reason"];
          referral_id: string | null;
          status: Database["public"]["Enums"]["free_month_status"];
          stripe_subscription_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          applied_at?: string | null;
          artisan_id: string;
          created_at?: string;
          id?: string;
          reason?: Database["public"]["Enums"]["free_month_reason"];
          referral_id?: string | null;
          status?: Database["public"]["Enums"]["free_month_status"];
          stripe_subscription_id?: string | null;
        };
        Update: {
          applied_at?: string | null;
          artisan_id?: string;
          created_at?: string;
          id?: string;
          reason?: Database["public"]["Enums"]["free_month_reason"];
          referral_id?: string | null;
          status?: Database["public"]["Enums"]["free_month_status"];
          stripe_subscription_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_free_months_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_free_months_referral_id_fkey";
            columns: ["referral_id"];
            isOneToOne: false;
            referencedRelation: "artisan_referrals";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_hours: {
        Row: {
          artisan_id: string;
          created_at: string;
          end_time: string;
          id: string;
          start_time: string;
          updated_at: string;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          end_time: string;
          id?: string;
          start_time: string;
          updated_at?: string;
          weekday: number;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          end_time?: string;
          id?: string;
          start_time?: string;
          updated_at?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_hours_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_invitations: {
        Row: {
          artisan_id: string | null;
          city: string | null;
          company: string;
          contact_name: string | null;
          created_at: string;
          email: string | null;
          id: string;
          joined_at: string | null;
          message: string | null;
          particulier_id: string;
          phone: string | null;
          status: Database["public"]["Enums"]["artisan_invitation_status"];
          ticket_id: string | null;
          trade_code: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id?: string | null;
          city?: string | null;
          company: string;
          contact_name?: string | null;
          created_at?: string;
          email?: string | null;
          id?: string;
          joined_at?: string | null;
          message?: string | null;
          particulier_id: string;
          phone?: string | null;
          status?: Database["public"]["Enums"]["artisan_invitation_status"];
          ticket_id?: string | null;
          trade_code?: string | null;
        };
        Update: {
          artisan_id?: string | null;
          city?: string | null;
          company?: string;
          contact_name?: string | null;
          created_at?: string;
          email?: string | null;
          id?: string;
          joined_at?: string | null;
          message?: string | null;
          particulier_id?: string;
          phone?: string | null;
          status?: Database["public"]["Enums"]["artisan_invitation_status"];
          ticket_id?: string | null;
          trade_code?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_invitations_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_invitations_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_invitations_trade_code_fkey";
            columns: ["trade_code"];
            isOneToOne: false;
            referencedRelation: "trades";
            referencedColumns: ["code"];
          },
        ];
      };
      artisan_lead_targets: {
        Row: {
          artisan_id: string;
          objectif: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          objectif: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          artisan_id?: string;
          objectif?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_lead_targets_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_letters: {
        Row: {
          address: string[];
          artisan_id: string;
          author_id: string | null;
          body: string;
          chantier_id: string | null;
          client_id: string | null;
          created_at: string;
          dated: string;
          id: string;
          recipient: string;
          subject: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string[];
          artisan_id: string;
          author_id?: string | null;
          body: string;
          chantier_id?: string | null;
          client_id?: string | null;
          created_at?: string;
          dated?: string;
          id?: string;
          recipient: string;
          subject: string;
          updated_at?: string;
        };
        Update: {
          address?: string[];
          artisan_id?: string;
          author_id?: string | null;
          body?: string;
          chantier_id?: string | null;
          client_id?: string | null;
          created_at?: string;
          dated?: string;
          id?: string;
          recipient?: string;
          subject?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_letters_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_letters_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_letters_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_members: {
        Row: {
          artisan_id: string;
          created_at: string;
          id: string;
          invited_by: string | null;
          role: Database["public"]["Enums"]["team_role"];
          suspended_at: string | null;
          suspended_reason: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          id?: string;
          invited_by?: string | null;
          role: Database["public"]["Enums"]["team_role"];
          suspended_at?: string | null;
          suspended_reason?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          id?: string;
          invited_by?: string | null;
          role?: Database["public"]["Enums"]["team_role"];
          suspended_at?: string | null;
          suspended_reason?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_members_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_memo_settings: {
        Row: {
          artisan_id: string;
          equipment: string[];
          site_references: string;
          team: string;
          updated_at: string;
          workers: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          equipment?: string[];
          site_references?: string;
          team?: string;
          updated_at?: string;
          workers?: number;
        };
        Update: {
          artisan_id?: string;
          equipment?: string[];
          site_references?: string;
          team?: string;
          updated_at?: string;
          workers?: number;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_memo_settings_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_note_photos: {
        Row: {
          created_at: string;
          id: string;
          note_id: string;
          path: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          note_id: string;
          path: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          note_id?: string;
          path?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_note_photos_note_id_fkey";
            columns: ["note_id"];
            isOneToOne: false;
            referencedRelation: "artisan_notes";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_notes: {
        Row: {
          artisan_id: string;
          body: string;
          chantier_id: string | null;
          client_id: string | null;
          created_at: string;
          id: string;
          pinned: boolean;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          body?: string;
          chantier_id?: string | null;
          client_id?: string | null;
          created_at?: string;
          id?: string;
          pinned?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          artisan_id?: string;
          body?: string;
          chantier_id?: string | null;
          client_id?: string | null;
          created_at?: string;
          id?: string;
          pinned?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_notes_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_notes_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_notes_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_photos: {
        Row: {
          artisan_id: string;
          created_at: string;
          id: string;
          sort_order: number;
          storage_path: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          id?: string;
          sort_order?: number;
          storage_path: string;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          id?: string;
          sort_order?: number;
          storage_path?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_photos_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_pricing_settings: {
        Row: {
          artisan_id: string;
          auto_draft: boolean;
          default_retention_mode: string | null;
          default_retention_percent: number | null;
          default_vat_bp: number | null;
          dictation_language: string | null;
          document_color: string;
          document_template: string;
          hour_cost_cents: number | null;
          hour_price_cents: number | null;
          installments_enabled: boolean;
          library_onboarded_at: string | null;
          library_trades: string[];
          margin_alert_bp: number | null;
          price_max_age_months: number;
          quote_note: string | null;
          quote_reminder_before_end: boolean;
          quote_reminder_days: number;
          quote_reminder_message: string | null;
          seeded_at: string | null;
          supply_coef_bp: number;
          updated_at: string;
          validity_days: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          auto_draft?: boolean;
          default_retention_mode?: string | null;
          default_retention_percent?: number | null;
          default_vat_bp?: number | null;
          dictation_language?: string | null;
          document_color?: string;
          document_template?: string;
          hour_cost_cents?: number | null;
          hour_price_cents?: number | null;
          installments_enabled?: boolean;
          library_onboarded_at?: string | null;
          library_trades?: string[];
          margin_alert_bp?: number | null;
          price_max_age_months?: number;
          quote_note?: string | null;
          quote_reminder_before_end?: boolean;
          quote_reminder_days?: number;
          quote_reminder_message?: string | null;
          seeded_at?: string | null;
          supply_coef_bp?: number;
          updated_at?: string;
          validity_days?: number;
        };
        Update: {
          artisan_id?: string;
          auto_draft?: boolean;
          default_retention_mode?: string | null;
          default_retention_percent?: number | null;
          default_vat_bp?: number | null;
          dictation_language?: string | null;
          document_color?: string;
          document_template?: string;
          hour_cost_cents?: number | null;
          hour_price_cents?: number | null;
          installments_enabled?: boolean;
          library_onboarded_at?: string | null;
          library_trades?: string[];
          margin_alert_bp?: number | null;
          price_max_age_months?: number;
          quote_note?: string | null;
          quote_reminder_before_end?: boolean;
          quote_reminder_days?: number;
          quote_reminder_message?: string | null;
          seeded_at?: string | null;
          supply_coef_bp?: number;
          updated_at?: string;
          validity_days?: number;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_pricing_settings_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_referral_codes: {
        Row: {
          artisan_id: string;
          code: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          code: string;
          created_at?: string;
        };
        Update: {
          artisan_id?: string;
          code?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_referral_codes_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_referrals: {
        Row: {
          cancel_reason: string | null;
          created_at: string;
          id: string;
          referred_artisan_id: string;
          referrer_artisan_id: string;
          rewarded_at: string | null;
          status: Database["public"]["Enums"]["referral_status"];
        };
        ComputedFields: never;
        Insert: {
          cancel_reason?: string | null;
          created_at?: string;
          id?: string;
          referred_artisan_id: string;
          referrer_artisan_id: string;
          rewarded_at?: string | null;
          status?: Database["public"]["Enums"]["referral_status"];
        };
        Update: {
          cancel_reason?: string | null;
          created_at?: string;
          id?: string;
          referred_artisan_id?: string;
          referrer_artisan_id?: string;
          rewarded_at?: string | null;
          status?: Database["public"]["Enums"]["referral_status"];
        };
        Relationships: [
          {
            foreignKeyName: "artisan_referrals_referred_artisan_id_fkey";
            columns: ["referred_artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_referrals_referrer_artisan_id_fkey";
            columns: ["referrer_artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_reviews: {
        Row: {
          admin_id: string | null;
          artisan_id: string;
          created_at: string;
          decision: Database["public"]["Enums"]["review_decision"];
          id: string;
          message: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          admin_id?: string | null;
          artisan_id: string;
          created_at?: string;
          decision: Database["public"]["Enums"]["review_decision"];
          id?: string;
          message?: string | null;
          updated_at?: string;
        };
        Update: {
          admin_id?: string | null;
          artisan_id?: string;
          created_at?: string;
          decision?: Database["public"]["Enums"]["review_decision"];
          id?: string;
          message?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_reviews_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_rge_qualifications: {
        Row: {
          artisan_id: string;
          code_qualification: string;
          created_at: string;
          date_debut: string | null;
          date_fin: string;
          domaine: string;
          id: string;
          meta_domaine: string | null;
          nom_certificat: string | null;
          nom_qualification: string;
          organisme: string;
          particulier: boolean | null;
          url_certificat: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          code_qualification: string;
          created_at?: string;
          date_debut?: string | null;
          date_fin: string;
          domaine: string;
          id?: string;
          meta_domaine?: string | null;
          nom_certificat?: string | null;
          nom_qualification: string;
          organisme: string;
          particulier?: boolean | null;
          url_certificat?: string | null;
        };
        Update: {
          artisan_id?: string;
          code_qualification?: string;
          created_at?: string;
          date_debut?: string | null;
          date_fin?: string;
          domaine?: string;
          id?: string;
          meta_domaine?: string | null;
          nom_certificat?: string | null;
          nom_qualification?: string;
          organisme?: string;
          particulier?: boolean | null;
          url_certificat?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_rge_qualifications_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_scores: {
        Row: {
          artisan_id: string;
          communication: number;
          delays: number;
          global_score: number;
          quality: number;
          review_count: number;
          updated_at: string;
          value_for_money: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          communication: number;
          delays: number;
          global_score: number;
          quality: number;
          review_count: number;
          updated_at?: string;
          value_for_money: number;
        };
        Update: {
          artisan_id?: string;
          communication?: number;
          delays?: number;
          global_score?: number;
          quality?: number;
          review_count?: number;
          updated_at?: string;
          value_for_money?: number;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_scores_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_spot_checks: {
        Row: {
          artisan_id: string;
          checked_at: string | null;
          checked_by: string | null;
          created_at: string;
          drawn_at: string;
          id: string;
          insurer_called: boolean;
          note: string | null;
          period: string;
          result: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          checked_at?: string | null;
          checked_by?: string | null;
          created_at?: string;
          drawn_at?: string;
          id?: string;
          insurer_called?: boolean;
          note?: string | null;
          period: string;
          result?: string | null;
        };
        Update: {
          artisan_id?: string;
          checked_at?: string | null;
          checked_by?: string | null;
          created_at?: string;
          drawn_at?: string;
          id?: string;
          insurer_called?: boolean;
          note?: string | null;
          period?: string;
          result?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_spot_checks_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_supplies: {
        Row: {
          artisan_id: string;
          created_at: string;
          designation: string;
          id: string;
          import_id: string | null;
          menao_supply_id: string | null;
          price_on: string | null;
          purchase_price_cents: number | null;
          reference: string | null;
          supplier: string | null;
          unit: Database["public"]["Enums"]["quote_unit"];
          updated_at: string;
          waste_bp: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          designation: string;
          id?: string;
          import_id?: string | null;
          menao_supply_id?: string | null;
          price_on?: string | null;
          purchase_price_cents?: number | null;
          reference?: string | null;
          supplier?: string | null;
          unit?: Database["public"]["Enums"]["quote_unit"];
          updated_at?: string;
          waste_bp?: number;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          designation?: string;
          id?: string;
          import_id?: string | null;
          menao_supply_id?: string | null;
          price_on?: string | null;
          purchase_price_cents?: number | null;
          reference?: string | null;
          supplier?: string | null;
          unit?: Database["public"]["Enums"]["quote_unit"];
          updated_at?: string;
          waste_bp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_supplies_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_supplies_import_id_fkey";
            columns: ["import_id"];
            isOneToOne: false;
            referencedRelation: "data_imports";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_supplies_menao_supply_id_fkey";
            columns: ["menao_supply_id"];
            isOneToOne: false;
            referencedRelation: "menao_supplies";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_territories: {
        Row: {
          artisan_id: string;
          created_at: string;
          departement_code: string | null;
          id: string;
          region_code: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          departement_code?: string | null;
          id?: string;
          region_code?: string | null;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          departement_code?: string | null;
          id?: string;
          region_code?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_territories_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_territories_departement_code_fkey";
            columns: ["departement_code"];
            isOneToOne: false;
            referencedRelation: "departements";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "artisan_territories_region_code_fkey";
            columns: ["region_code"];
            isOneToOne: false;
            referencedRelation: "regions";
            referencedColumns: ["code"];
          },
        ];
      };
      artisan_trades: {
        Row: {
          artisan_id: string;
          created_at: string;
          id: string;
          trade_code: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          id?: string;
          trade_code: string;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          id?: string;
          trade_code?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_trades_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_trades_trade_code_fkey";
            columns: ["trade_code"];
            isOneToOne: false;
            referencedRelation: "trades";
            referencedColumns: ["code"];
          },
        ];
      };
      artisan_welcome_gifts: {
        Row: {
          adresse_code_postal: string | null;
          adresse_commune: string | null;
          adresse_ligne: string | null;
          artisan_id: string;
          chosen_at: string | null;
          created_at: string;
          item: Database["public"]["Enums"]["welcome_gift_item"] | null;
          recipient: string | null;
          referral_id: string | null;
          size: string | null;
          ticket_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          adresse_code_postal?: string | null;
          adresse_commune?: string | null;
          adresse_ligne?: string | null;
          artisan_id: string;
          chosen_at?: string | null;
          created_at?: string;
          item?: Database["public"]["Enums"]["welcome_gift_item"] | null;
          recipient?: string | null;
          referral_id?: string | null;
          size?: string | null;
          ticket_id?: string | null;
        };
        Update: {
          adresse_code_postal?: string | null;
          adresse_commune?: string | null;
          adresse_ligne?: string | null;
          artisan_id?: string;
          chosen_at?: string | null;
          created_at?: string;
          item?: Database["public"]["Enums"]["welcome_gift_item"] | null;
          recipient?: string | null;
          referral_id?: string | null;
          size?: string | null;
          ticket_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_welcome_gifts_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_welcome_gifts_referral_id_fkey";
            columns: ["referral_id"];
            isOneToOne: false;
            referencedRelation: "artisan_referrals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_welcome_gifts_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_work_components: {
        Row: {
          cost_cents: number | null;
          id: string;
          kind: string;
          label: string | null;
          position: number;
          quantity_milli: number;
          supply_id: string | null;
          work_id: string;
        };
        ComputedFields: never;
        Insert: {
          cost_cents?: number | null;
          id?: string;
          kind: string;
          label?: string | null;
          position: number;
          quantity_milli: number;
          supply_id?: string | null;
          work_id: string;
        };
        Update: {
          cost_cents?: number | null;
          id?: string;
          kind?: string;
          label?: string | null;
          position?: number;
          quantity_milli?: number;
          supply_id?: string | null;
          work_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_work_components_supply_id_fkey";
            columns: ["supply_id"];
            isOneToOne: false;
            referencedRelation: "artisan_supplies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_work_components_work_id_fkey";
            columns: ["work_id"];
            isOneToOne: false;
            referencedRelation: "artisan_works";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_work_types: {
        Row: {
          artisan_id: string;
          created_at: string;
          id: string;
          updated_at: string;
          work_type_code: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          id?: string;
          updated_at?: string;
          work_type_code: string;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          id?: string;
          updated_at?: string;
          work_type_code?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_work_types_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_work_types_work_type_code_fkey";
            columns: ["work_type_code"];
            isOneToOne: false;
            referencedRelation: "work_types";
            referencedColumns: ["code"];
          },
        ];
      };
      artisan_works: {
        Row: {
          artisan_id: string;
          created_at: string;
          description: string | null;
          designation: string;
          detailed: boolean;
          id: string;
          import_id: string | null;
          line_type: Database["public"]["Enums"]["quote_line_type"];
          manual_price_cents: number | null;
          menao_work_id: string | null;
          price_cents: number | null;
          price_pick: string;
          source: string;
          unit: Database["public"]["Enums"]["quote_unit"];
          updated_at: string;
          vat_rate_bp: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          description?: string | null;
          designation: string;
          detailed?: boolean;
          id?: string;
          import_id?: string | null;
          line_type?: Database["public"]["Enums"]["quote_line_type"];
          manual_price_cents?: number | null;
          menao_work_id?: string | null;
          price_cents?: number | null;
          price_pick?: string;
          source?: string;
          unit?: Database["public"]["Enums"]["quote_unit"];
          updated_at?: string;
          vat_rate_bp?: number;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          description?: string | null;
          designation?: string;
          detailed?: boolean;
          id?: string;
          import_id?: string | null;
          line_type?: Database["public"]["Enums"]["quote_line_type"];
          manual_price_cents?: number | null;
          menao_work_id?: string | null;
          price_cents?: number | null;
          price_pick?: string;
          source?: string;
          unit?: Database["public"]["Enums"]["quote_unit"];
          updated_at?: string;
          vat_rate_bp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_works_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_works_import_id_fkey";
            columns: ["import_id"];
            isOneToOne: false;
            referencedRelation: "data_imports";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisan_works_menao_work_id_fkey";
            columns: ["menao_work_id"];
            isOneToOne: false;
            referencedRelation: "menao_works";
            referencedColumns: ["id"];
          },
        ];
      };
      artisan_zones: {
        Row: {
          artisan_id: string;
          code_insee: string;
          created_at: string;
          id: string;
          nom: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          code_insee: string;
          created_at?: string;
          id?: string;
          nom: string;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          code_insee?: string;
          created_at?: string;
          id?: string;
          nom?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artisan_zones_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      artisans: {
        Row: {
          adresse_code_insee: string | null;
          adresse_code_postal: string | null;
          adresse_commune: string | null;
          adresse_ligne: string | null;
          ape_code: string | null;
          ape_eligible: boolean | null;
          assujetti_tva: boolean | null;
          available_from: string | null;
          base_code_insee: string | null;
          base_label: string | null;
          base_location: unknown;
          budget_minimum: Database["public"]["Enums"]["project_budget"] | null;
          capital_social_cents: number | null;
          compte_essai: boolean;
          connect_alma_status: string | null;
          connect_charges_enabled: boolean;
          connect_details_submitted: boolean;
          connect_disabled_reason: string | null;
          connect_payouts_enabled: boolean;
          connect_requirements_deadline: string | null;
          connect_requirements_due: string[];
          connect_requirements_pending: string[];
          connect_updated_at: string | null;
          created_at: string;
          date_creation_entreprise: string | null;
          decennale_non_soumis: boolean;
          default_deposit_percent: number;
          default_start_percent: number;
          diplome_metier: Database["public"]["Enums"]["diplome_metier"] | null;
          essai_code_id: string | null;
          examples_hidden_at: string | null;
          experience_years: number | null;
          forme_juridique_code: string | null;
          google_checked_at: string | null;
          google_rating: number | null;
          google_review_count: number | null;
          google_url: string | null;
          id: string;
          image_logo: boolean;
          immatriculation: string | null;
          indexable: boolean;
          is_dirigeant: boolean | null;
          job_max_cents: number | null;
          job_min_cents: number;
          logiciel: boolean;
          logo_path: string | null;
          masque_public: boolean;
          metier_feminin: boolean;
          metier_principal: string | null;
          nom_commercial: string | null;
          paused: boolean;
          plan_choisi: string | null;
          planning_updated_at: string | null;
          presentation: string | null;
          radiated_at: string | null;
          radiation_reason: string | null;
          radius_km: number | null;
          raison_sociale: string | null;
          refusal_reason: string | null;
          regime_tva: string | null;
          registre_statut: string | null;
          registre_verifie_le: string | null;
          rge_checked_at: string | null;
          siren: string | null;
          sirene_active: boolean | null;
          sirene_checked_at: string | null;
          sirene_partial: boolean;
          siret: string | null;
          slug: string | null;
          status: Database["public"]["Enums"]["artisan_status"];
          stripe_account_id: string | null;
          stripe_customer_id: string | null;
          submitted_at: string | null;
          suspension_reason: string | null;
          tva_confirmee_le: string | null;
          tva_intracom: string | null;
          tva_sur_debits: boolean;
          updated_at: string;
          user_id: string;
          zone_mode: Database["public"]["Enums"]["zone_mode"] | null;
        };
        ComputedFields: never;
        Insert: {
          adresse_code_insee?: string | null;
          adresse_code_postal?: string | null;
          adresse_commune?: string | null;
          adresse_ligne?: string | null;
          ape_code?: string | null;
          ape_eligible?: boolean | null;
          assujetti_tva?: boolean | null;
          available_from?: string | null;
          base_code_insee?: string | null;
          base_label?: string | null;
          base_location?: unknown;
          budget_minimum?: Database["public"]["Enums"]["project_budget"] | null;
          capital_social_cents?: number | null;
          compte_essai?: boolean;
          connect_alma_status?: string | null;
          connect_charges_enabled?: boolean;
          connect_details_submitted?: boolean;
          connect_disabled_reason?: string | null;
          connect_payouts_enabled?: boolean;
          connect_requirements_deadline?: string | null;
          connect_requirements_due?: string[];
          connect_requirements_pending?: string[];
          connect_updated_at?: string | null;
          created_at?: string;
          date_creation_entreprise?: string | null;
          decennale_non_soumis?: boolean;
          default_deposit_percent?: number;
          default_start_percent?: number;
          diplome_metier?: Database["public"]["Enums"]["diplome_metier"] | null;
          essai_code_id?: string | null;
          examples_hidden_at?: string | null;
          experience_years?: number | null;
          forme_juridique_code?: string | null;
          google_checked_at?: string | null;
          google_rating?: number | null;
          google_review_count?: number | null;
          google_url?: string | null;
          id?: string;
          image_logo?: boolean;
          immatriculation?: string | null;
          indexable?: boolean;
          is_dirigeant?: boolean | null;
          job_max_cents?: number | null;
          job_min_cents?: number;
          logiciel?: boolean;
          logo_path?: string | null;
          masque_public?: boolean;
          metier_feminin?: boolean;
          metier_principal?: string | null;
          nom_commercial?: string | null;
          paused?: boolean;
          plan_choisi?: string | null;
          planning_updated_at?: string | null;
          presentation?: string | null;
          radiated_at?: string | null;
          radiation_reason?: string | null;
          radius_km?: number | null;
          raison_sociale?: string | null;
          refusal_reason?: string | null;
          regime_tva?: string | null;
          registre_statut?: string | null;
          registre_verifie_le?: string | null;
          rge_checked_at?: string | null;
          siren?: never;
          sirene_active?: boolean | null;
          sirene_checked_at?: string | null;
          sirene_partial?: boolean;
          siret?: string | null;
          slug?: string | null;
          status?: Database["public"]["Enums"]["artisan_status"];
          stripe_account_id?: string | null;
          stripe_customer_id?: string | null;
          submitted_at?: string | null;
          suspension_reason?: string | null;
          tva_confirmee_le?: string | null;
          tva_intracom?: never;
          tva_sur_debits?: boolean;
          updated_at?: string;
          user_id: string;
          zone_mode?: Database["public"]["Enums"]["zone_mode"] | null;
        };
        Update: {
          adresse_code_insee?: string | null;
          adresse_code_postal?: string | null;
          adresse_commune?: string | null;
          adresse_ligne?: string | null;
          ape_code?: string | null;
          ape_eligible?: boolean | null;
          assujetti_tva?: boolean | null;
          available_from?: string | null;
          base_code_insee?: string | null;
          base_label?: string | null;
          base_location?: unknown;
          budget_minimum?: Database["public"]["Enums"]["project_budget"] | null;
          capital_social_cents?: number | null;
          compte_essai?: boolean;
          connect_alma_status?: string | null;
          connect_charges_enabled?: boolean;
          connect_details_submitted?: boolean;
          connect_disabled_reason?: string | null;
          connect_payouts_enabled?: boolean;
          connect_requirements_deadline?: string | null;
          connect_requirements_due?: string[];
          connect_requirements_pending?: string[];
          connect_updated_at?: string | null;
          created_at?: string;
          date_creation_entreprise?: string | null;
          decennale_non_soumis?: boolean;
          default_deposit_percent?: number;
          default_start_percent?: number;
          diplome_metier?: Database["public"]["Enums"]["diplome_metier"] | null;
          essai_code_id?: string | null;
          examples_hidden_at?: string | null;
          experience_years?: number | null;
          forme_juridique_code?: string | null;
          google_checked_at?: string | null;
          google_rating?: number | null;
          google_review_count?: number | null;
          google_url?: string | null;
          id?: string;
          image_logo?: boolean;
          immatriculation?: string | null;
          indexable?: boolean;
          is_dirigeant?: boolean | null;
          job_max_cents?: number | null;
          job_min_cents?: number;
          logiciel?: boolean;
          logo_path?: string | null;
          masque_public?: boolean;
          metier_feminin?: boolean;
          metier_principal?: string | null;
          nom_commercial?: string | null;
          paused?: boolean;
          plan_choisi?: string | null;
          planning_updated_at?: string | null;
          presentation?: string | null;
          radiated_at?: string | null;
          radiation_reason?: string | null;
          radius_km?: number | null;
          raison_sociale?: string | null;
          refusal_reason?: string | null;
          regime_tva?: string | null;
          registre_statut?: string | null;
          registre_verifie_le?: string | null;
          rge_checked_at?: string | null;
          siren?: never;
          sirene_active?: boolean | null;
          sirene_checked_at?: string | null;
          sirene_partial?: boolean;
          siret?: string | null;
          slug?: string | null;
          status?: Database["public"]["Enums"]["artisan_status"];
          stripe_account_id?: string | null;
          stripe_customer_id?: string | null;
          submitted_at?: string | null;
          suspension_reason?: string | null;
          tva_confirmee_le?: string | null;
          tva_intracom?: never;
          tva_sur_debits?: boolean;
          updated_at?: string;
          user_id?: string;
          zone_mode?: Database["public"]["Enums"]["zone_mode"] | null;
        };
        Relationships: [
          {
            foreignKeyName: "artisans_essai_code_id_fkey";
            columns: ["essai_code_id"];
            isOneToOne: false;
            referencedRelation: "test_codes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artisans_metier_principal_fkey";
            columns: ["metier_principal"];
            isOneToOne: false;
            referencedRelation: "trades";
            referencedColumns: ["code"];
          },
        ];
      };
      assistant_actions: {
        Row: {
          accorde_le: string | null;
          appris_at: string | null;
          args: NonNullable<Json>;
          artisan_id: string;
          created_at: string;
          done_at: string | null;
          id: string;
          kind: string;
          message_id: string;
          part_le: string | null;
          position: number;
          propose: string | null;
          refusee: boolean;
          seule: boolean;
          status: string;
          undo: Json | null;
          user_id: string;
          view: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          accorde_le?: string | null;
          appris_at?: string | null;
          args: NonNullable<Json>;
          artisan_id: string;
          created_at?: string;
          done_at?: string | null;
          id?: string;
          kind: string;
          message_id: string;
          part_le?: string | null;
          position?: number;
          propose?: string | null;
          refusee?: boolean;
          seule?: boolean;
          status?: string;
          undo?: Json | null;
          user_id: string;
          view: NonNullable<Json>;
        };
        Update: {
          accorde_le?: string | null;
          appris_at?: string | null;
          args?: NonNullable<Json>;
          artisan_id?: string;
          created_at?: string;
          done_at?: string | null;
          id?: string;
          kind?: string;
          message_id?: string;
          part_le?: string | null;
          position?: number;
          propose?: string | null;
          refusee?: boolean;
          seule?: boolean;
          status?: string;
          undo?: Json | null;
          user_id?: string;
          view?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "assistant_actions_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assistant_actions_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "assistant_messages";
            referencedColumns: ["id"];
          },
        ];
      };
      assistant_calls: {
        Row: {
          artisan_id: string;
          faits: NonNullable<Json>;
          fini_le: string | null;
          id: string;
          jour: string;
          moment: string;
          ouverture: string;
          rappele_le: string | null;
          repondu_le: string | null;
          sonne_le: string;
          statut: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          faits?: NonNullable<Json>;
          fini_le?: string | null;
          id?: string;
          jour: string;
          moment: string;
          ouverture: string;
          rappele_le?: string | null;
          repondu_le?: string | null;
          sonne_le?: string;
          statut?: string;
          user_id: string;
        };
        Update: {
          artisan_id?: string;
          faits?: NonNullable<Json>;
          fini_le?: string | null;
          id?: string;
          jour?: string;
          moment?: string;
          ouverture?: string;
          rappele_le?: string | null;
          repondu_le?: string | null;
          sonne_le?: string;
          statut?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assistant_calls_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      assistant_cost_alerts: {
        Row: {
          artisan_id: string;
          cost_cents: number;
          created_at: string;
          month: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          cost_cents: number;
          created_at?: string;
          month: string;
        };
        Update: {
          artisan_id?: string;
          cost_cents?: number;
          created_at?: string;
          month?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assistant_cost_alerts_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      assistant_files: {
        Row: {
          artisan_id: string;
          clip: number | null;
          created_at: string;
          id: string;
          kind: string;
          message_id: string;
          mime: string;
          name: string;
          path: string;
          position: number;
          second: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          clip?: number | null;
          created_at?: string;
          id?: string;
          kind: string;
          message_id: string;
          mime: string;
          name: string;
          path: string;
          position: number;
          second?: number | null;
          user_id: string;
        };
        Update: {
          artisan_id?: string;
          clip?: number | null;
          created_at?: string;
          id?: string;
          kind?: string;
          message_id?: string;
          mime?: string;
          name?: string;
          path?: string;
          position?: number;
          second?: number | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assistant_files_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assistant_files_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "assistant_messages";
            referencedColumns: ["id"];
          },
        ];
      };
      assistant_habits: {
        Row: {
          actif: boolean;
          artisan_id: string;
          consigne: string;
          created_at: string;
          dernier: string | null;
          dernier_le: string | null;
          en_cours_le: string | null;
          essais: number;
          etat: string;
          heure: number;
          id: string;
          modele: string | null;
          prochaine: string | null;
          rythme: NonNullable<Json>;
          session_id: string | null;
          titre: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          actif?: boolean;
          artisan_id: string;
          consigne: string;
          created_at?: string;
          dernier?: string | null;
          dernier_le?: string | null;
          en_cours_le?: string | null;
          essais?: number;
          etat?: string;
          heure: number;
          id?: string;
          modele?: string | null;
          prochaine?: string | null;
          rythme: NonNullable<Json>;
          session_id?: string | null;
          titre: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          actif?: boolean;
          artisan_id?: string;
          consigne?: string;
          created_at?: string;
          dernier?: string | null;
          dernier_le?: string | null;
          en_cours_le?: string | null;
          essais?: number;
          etat?: string;
          heure?: number;
          id?: string;
          modele?: string | null;
          prochaine?: string | null;
          rythme?: NonNullable<Json>;
          session_id?: string | null;
          titre?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assistant_habits_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      assistant_messages: {
        Row: {
          appel_id: string | null;
          artisan_id: string;
          content: string;
          created_at: string;
          habitude_id: string | null;
          hors_quota: boolean;
          id: string;
          mission: Json | null;
          moment: string | null;
          moment_le: string | null;
          passage: number;
          result: Json | null;
          role: string;
          status: string;
          user_id: string;
          vu_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          appel_id?: string | null;
          artisan_id: string;
          content?: string;
          created_at?: string;
          habitude_id?: string | null;
          hors_quota?: boolean;
          id?: string;
          mission?: Json | null;
          moment?: string | null;
          moment_le?: string | null;
          passage?: number;
          result?: Json | null;
          role: string;
          status?: string;
          user_id: string;
          vu_at?: string | null;
        };
        Update: {
          appel_id?: string | null;
          artisan_id?: string;
          content?: string;
          created_at?: string;
          habitude_id?: string | null;
          hors_quota?: boolean;
          id?: string;
          mission?: Json | null;
          moment?: string | null;
          moment_le?: string | null;
          passage?: number;
          result?: Json | null;
          role?: string;
          status?: string;
          user_id?: string;
          vu_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "assistant_messages_appel_id_fkey";
            columns: ["appel_id"];
            isOneToOne: false;
            referencedRelation: "assistant_calls";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assistant_messages_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assistant_messages_habitude_id_fkey";
            columns: ["habitude_id"];
            isOneToOne: false;
            referencedRelation: "assistant_habits";
            referencedColumns: ["id"];
          },
        ];
      };
      assistant_notes: {
        Row: {
          artisan_id: string;
          body: string;
          chantier_id: string | null;
          client_id: string | null;
          created_at: string;
          id: string;
          origine: string;
          sujet: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          body: string;
          chantier_id?: string | null;
          client_id?: string | null;
          created_at?: string;
          id?: string;
          origine?: string;
          sujet?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          artisan_id?: string;
          body?: string;
          chantier_id?: string | null;
          client_id?: string | null;
          created_at?: string;
          id?: string;
          origine?: string;
          sujet?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assistant_notes_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assistant_notes_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assistant_notes_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      assistant_preparations: {
        Row: {
          appointment_id: string | null;
          args: NonNullable<Json>;
          artisan_id: string;
          attempts: number;
          autonome: boolean;
          chantier_id: string | null;
          created_at: string;
          decidee_le: string | null;
          expirait_le: string | null;
          failure: string | null;
          geste: string;
          id: string;
          locked_at: string | null;
          modifiee: boolean;
          part_le: string | null;
          partie_le: string | null;
          preparer_a: string;
          prete_le: string | null;
          quote_id: string | null;
          request_id: string | null;
          revoir_le: string | null;
          seule: boolean;
          source: string;
          statut: string;
          texte: string | null;
          user_id: string;
          view: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          appointment_id?: string | null;
          args?: NonNullable<Json>;
          artisan_id: string;
          attempts?: number;
          autonome?: boolean;
          chantier_id?: string | null;
          created_at?: string;
          decidee_le?: string | null;
          expirait_le?: string | null;
          failure?: string | null;
          geste: string;
          id?: string;
          locked_at?: string | null;
          modifiee?: boolean;
          part_le?: string | null;
          partie_le?: string | null;
          preparer_a?: string;
          prete_le?: string | null;
          quote_id?: string | null;
          request_id?: string | null;
          revoir_le?: string | null;
          seule?: boolean;
          source: string;
          statut?: string;
          texte?: string | null;
          user_id: string;
          view?: NonNullable<Json>;
        };
        Update: {
          appointment_id?: string | null;
          args?: NonNullable<Json>;
          artisan_id?: string;
          attempts?: number;
          autonome?: boolean;
          chantier_id?: string | null;
          created_at?: string;
          decidee_le?: string | null;
          expirait_le?: string | null;
          failure?: string | null;
          geste?: string;
          id?: string;
          locked_at?: string | null;
          modifiee?: boolean;
          part_le?: string | null;
          partie_le?: string | null;
          preparer_a?: string;
          prete_le?: string | null;
          quote_id?: string | null;
          request_id?: string | null;
          revoir_le?: string | null;
          seule?: boolean;
          source?: string;
          statut?: string;
          texte?: string | null;
          user_id?: string;
          view?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "assistant_preparations_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assistant_preparations_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assistant_preparations_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assistant_preparations_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assistant_preparations_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      assistant_reminders: {
        Row: {
          artisan_id: string;
          body: string;
          chantier_id: string | null;
          created_at: string;
          id: string;
          remind_at: string;
          sent_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          body: string;
          chantier_id?: string | null;
          created_at?: string;
          id?: string;
          remind_at: string;
          sent_at?: string | null;
          user_id: string;
        };
        Update: {
          artisan_id?: string;
          body?: string;
          chantier_id?: string | null;
          created_at?: string;
          id?: string;
          remind_at?: string;
          sent_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assistant_reminders_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assistant_reminders_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      assistant_settings: {
        Row: {
          apprendre: boolean;
          artisan_id: string;
          clients: boolean;
          confiance: NonNullable<Json>;
          delai: number;
          heure: number;
          matin: boolean;
          matin_appel: boolean;
          refus: NonNullable<Json>;
          soir: boolean;
          soir_a: number;
          soir_appel: boolean;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          apprendre?: boolean;
          artisan_id: string;
          clients?: boolean;
          confiance?: NonNullable<Json>;
          delai?: number;
          heure?: number;
          matin?: boolean;
          matin_appel?: boolean;
          refus?: NonNullable<Json>;
          soir?: boolean;
          soir_a?: number;
          soir_appel?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          apprendre?: boolean;
          artisan_id?: string;
          clients?: boolean;
          confiance?: NonNullable<Json>;
          delai?: number;
          heure?: number;
          matin?: boolean;
          matin_appel?: boolean;
          refus?: NonNullable<Json>;
          soir?: boolean;
          soir_a?: number;
          soir_appel?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assistant_settings_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      assistant_trash: {
        Row: {
          bucket: string;
          created_at: string;
          id: number;
          path: string;
        };
        ComputedFields: never;
        Insert: {
          bucket: string;
          created_at?: string;
          id?: never;
          path: string;
        };
        Update: {
          bucket?: string;
          created_at?: string;
          id?: never;
          path?: string;
        };
        Relationships: [];
      };
      assistant_usage: {
        Row: {
          artisan_id: string;
          month: string;
          questions: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          month: string;
          questions?: number;
          user_id: string;
        };
        Update: {
          artisan_id?: string;
          month?: string;
          questions?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assistant_usage_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      assistant_voice_usage: {
        Row: {
          artisan_id: string;
          month: string;
          seconds: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          month: string;
          seconds?: number;
        };
        Update: {
          artisan_id?: string;
          month?: string;
          seconds?: number;
        };
        Relationships: [
          {
            foreignKeyName: "assistant_voice_usage_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          data: NonNullable<Json>;
          id: string;
          target_id: string | null;
          target_type: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          id?: string;
          target_id?: string | null;
          target_type: string;
          updated_at?: string;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          id?: string;
          target_id?: string | null;
          target_type?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      badges: {
        Row: {
          active: boolean;
          code: string;
          description: string;
          label: string;
          metric: string;
          position: number;
          target: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          code: string;
          description: string;
          label: string;
          metric: string;
          position?: number;
          target: number;
        };
        Update: {
          active?: boolean;
          code?: string;
          description?: string;
          label?: string;
          metric?: string;
          position?: number;
          target?: number;
        };
        Relationships: [];
      };
      blocked_identities: {
        Row: {
          artisan_id: string | null;
          created_at: string;
          id: string;
          kind: string;
          value: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id?: string | null;
          created_at?: string;
          id?: string;
          kind: string;
          value: string;
        };
        Update: {
          artisan_id?: string | null;
          created_at?: string;
          id?: string;
          kind?: string;
          value?: string;
        };
        Relationships: [
          {
            foreignKeyName: "blocked_identities_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      camille_recaps: {
        Row: {
          day: string;
          sent_at: string;
        };
        ComputedFields: never;
        Insert: {
          day: string;
          sent_at?: string;
        };
        Update: {
          day?: string;
          sent_at?: string;
        };
        Relationships: [];
      };
      candidate_cv_deletions: {
        Row: {
          created_at: string;
          cv_path: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          cv_path: string;
        };
        Update: {
          created_at?: string;
          cv_path?: string;
        };
        Relationships: [];
      };
      certifications: {
        Row: {
          artisan_id: string;
          created_at: string;
          date_fin: string;
          id: string;
          numero: string;
          type: Database["public"]["Enums"]["certification_type"];
          updated_at: string;
          verified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          date_fin: string;
          id?: string;
          numero: string;
          type: Database["public"]["Enums"]["certification_type"];
          updated_at?: string;
          verified_at?: string | null;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          date_fin?: string;
          id?: string;
          numero?: string;
          type?: Database["public"]["Enums"]["certification_type"];
          updated_at?: string;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "certifications_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      chantier_assignments: {
        Row: {
          assigned_by: string | null;
          chantier_id: string;
          created_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_by?: string | null;
          chantier_id: string;
          created_at?: string;
          user_id: string;
        };
        Update: {
          assigned_by?: string | null;
          chantier_id?: string;
          created_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chantier_assignments_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chantier_assignments_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "artisan_members";
            referencedColumns: ["user_id"];
          },
        ];
      };
      chantier_events: {
        Row: {
          actor_id: string | null;
          actor_role: string;
          chantier_id: string;
          created_at: string;
          details: NonNullable<Json>;
          event: Database["public"]["Enums"]["chantier_event"];
          from_status: Database["public"]["Enums"]["chantier_status"];
          id: string;
          to_status: Database["public"]["Enums"]["chantier_status"];
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          actor_role: string;
          chantier_id: string;
          created_at?: string;
          details?: NonNullable<Json>;
          event: Database["public"]["Enums"]["chantier_event"];
          from_status: Database["public"]["Enums"]["chantier_status"];
          id?: string;
          to_status: Database["public"]["Enums"]["chantier_status"];
        };
        Update: {
          actor_id?: string | null;
          actor_role?: string;
          chantier_id?: string;
          created_at?: string;
          details?: NonNullable<Json>;
          event?: Database["public"]["Enums"]["chantier_event"];
          from_status?: Database["public"]["Enums"]["chantier_status"];
          id?: string;
          to_status?: Database["public"]["Enums"]["chantier_status"];
        };
        Relationships: [
          {
            foreignKeyName: "chantier_events_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      chantier_notes: {
        Row: {
          author_id: string | null;
          body: string;
          chantier_id: string;
          created_at: string;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          body: string;
          chantier_id: string;
          created_at?: string;
          id?: string;
        };
        Update: {
          author_id?: string | null;
          body?: string;
          chantier_id?: string;
          created_at?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chantier_notes_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      chantier_questions: {
        Row: {
          artisan_id: string;
          chantier_id: string;
          created_at: string;
          id: string;
          question: string;
          reponse: string | null;
          transmise_le: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          chantier_id: string;
          created_at?: string;
          id?: string;
          question: string;
          reponse?: string | null;
          transmise_le?: string | null;
          user_id: string;
        };
        Update: {
          artisan_id?: string;
          chantier_id?: string;
          created_at?: string;
          id?: string;
          question?: string;
          reponse?: string | null;
          transmise_le?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chantier_questions_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chantier_questions_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      chantier_reports: {
        Row: {
          artisan_id: string;
          chantier_id: string;
          created_at: string;
          kind: Database["public"]["Enums"]["artisan_report_kind"];
          project_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          chantier_id: string;
          created_at?: string;
          kind: Database["public"]["Enums"]["artisan_report_kind"];
          project_id: string;
        };
        Update: {
          artisan_id?: string;
          chantier_id?: string;
          created_at?: string;
          kind?: Database["public"]["Enums"]["artisan_report_kind"];
          project_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chantier_reports_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chantier_reports_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: true;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chantier_reports_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      chantier_retentions: {
        Row: {
          alert_day_at: string | null;
          alert_j30_at: string | null;
          artisan_id: string;
          chantier_id: string;
          claimed_at: string | null;
          created_at: string;
          percent: number;
          quote_id: string;
          received_on: string | null;
          reserve_at: string | null;
          reserve_lifted_at: string | null;
          reserve_source: string | null;
          reserve_text: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          alert_day_at?: string | null;
          alert_j30_at?: string | null;
          artisan_id: string;
          chantier_id: string;
          claimed_at?: string | null;
          created_at?: string;
          percent: number;
          quote_id: string;
          received_on?: string | null;
          reserve_at?: string | null;
          reserve_lifted_at?: string | null;
          reserve_source?: string | null;
          reserve_text?: string | null;
          updated_at?: string;
        };
        Update: {
          alert_day_at?: string | null;
          alert_j30_at?: string | null;
          artisan_id?: string;
          chantier_id?: string;
          claimed_at?: string | null;
          created_at?: string;
          percent?: number;
          quote_id?: string;
          received_on?: string | null;
          reserve_at?: string | null;
          reserve_lifted_at?: string | null;
          reserve_source?: string | null;
          reserve_text?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chantier_retentions_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chantier_retentions_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: true;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chantier_retentions_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
        ];
      };
      chantier_showcases: {
        Row: {
          after_path: string;
          answered_at: string | null;
          artisan_id: string;
          asked_at: string;
          before_path: string | null;
          body: string | null;
          chantier_id: string;
          declared: boolean;
          id: string;
          public_after: string | null;
          public_before: string | null;
          published_at: string | null;
          status: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          after_path: string;
          answered_at?: string | null;
          artisan_id: string;
          asked_at?: string;
          before_path?: string | null;
          body?: string | null;
          chantier_id: string;
          declared?: boolean;
          id?: string;
          public_after?: string | null;
          public_before?: string | null;
          published_at?: string | null;
          status?: string;
          title: string;
        };
        Update: {
          after_path?: string;
          answered_at?: string | null;
          artisan_id?: string;
          asked_at?: string;
          before_path?: string | null;
          body?: string | null;
          chantier_id?: string;
          declared?: boolean;
          id?: string;
          public_after?: string | null;
          public_before?: string | null;
          published_at?: string | null;
          status?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chantier_showcases_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chantier_showcases_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: true;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      chantier_transitions: {
        Row: {
          event: Database["public"]["Enums"]["chantier_event"];
          from_status: Database["public"]["Enums"]["chantier_status"];
          to_status: Database["public"]["Enums"]["chantier_status"];
        };
        ComputedFields: never;
        Insert: {
          event: Database["public"]["Enums"]["chantier_event"];
          from_status: Database["public"]["Enums"]["chantier_status"];
          to_status: Database["public"]["Enums"]["chantier_status"];
        };
        Update: {
          event?: Database["public"]["Enums"]["chantier_event"];
          from_status?: Database["public"]["Enums"]["chantier_status"];
          to_status?: Database["public"]["Enums"]["chantier_status"];
        };
        Relationships: [];
      };
      chantier_updates: {
        Row: {
          author_id: string | null;
          chantier_id: string;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["chantier_update_kind"];
          message: string | null;
          storage_path: string | null;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          chantier_id: string;
          created_at?: string;
          id?: string;
          kind: Database["public"]["Enums"]["chantier_update_kind"];
          message?: string | null;
          storage_path?: string | null;
        };
        Update: {
          author_id?: string | null;
          chantier_id?: string;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["chantier_update_kind"];
          message?: string | null;
          storage_path?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "chantier_updates_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      chantier_work_slots: {
        Row: {
          artisan_id: string;
          chantier_id: string;
          created_at: string;
          created_by: string | null;
          ends_at: string;
          id: string;
          starts_at: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          chantier_id: string;
          created_at?: string;
          created_by?: string | null;
          ends_at: string;
          id?: string;
          starts_at: string;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          chantier_id?: string;
          created_at?: string;
          created_by?: string | null;
          ends_at?: string;
          id?: string;
          starts_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chantier_work_slots_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chantier_work_slots_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      chantiers: {
        Row: {
          adresse: string | null;
          artisan_id: string;
          client_id: string | null;
          code_postal: string | null;
          created_at: string;
          id: string;
          import_id: string | null;
          origin: string;
          particulier_id: string | null;
          project_id: string | null;
          request_id: string | null;
          review_reminded_at: string | null;
          start_at: string | null;
          status: Database["public"]["Enums"]["chantier_status"];
          title: string;
          updated_at: string;
          ville_nom: string | null;
        };
        ComputedFields: never;
        Insert: {
          adresse?: string | null;
          artisan_id: string;
          client_id?: string | null;
          code_postal?: string | null;
          created_at?: string;
          id?: string;
          import_id?: string | null;
          origin?: string;
          particulier_id?: string | null;
          project_id?: string | null;
          request_id?: string | null;
          review_reminded_at?: string | null;
          start_at?: string | null;
          status?: Database["public"]["Enums"]["chantier_status"];
          title: string;
          updated_at?: string;
          ville_nom?: string | null;
        };
        Update: {
          adresse?: string | null;
          artisan_id?: string;
          client_id?: string | null;
          code_postal?: string | null;
          created_at?: string;
          id?: string;
          import_id?: string | null;
          origin?: string;
          particulier_id?: string | null;
          project_id?: string | null;
          request_id?: string | null;
          review_reminded_at?: string | null;
          start_at?: string | null;
          status?: Database["public"]["Enums"]["chantier_status"];
          title?: string;
          updated_at?: string;
          ville_nom?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "chantiers_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chantiers_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chantiers_import_id_fkey";
            columns: ["import_id"];
            isOneToOne: false;
            referencedRelation: "data_imports";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chantiers_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chantiers_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: true;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      client_logements: {
        Row: {
          adresse: string | null;
          annee_construction: number | null;
          ascenseur: boolean | null;
          chauffage: string | null;
          code_postal: string | null;
          created_at: string;
          etage: number | null;
          id: string;
          kind: string | null;
          nom: string | null;
          pieces: number | null;
          statut: string | null;
          surface_m2: number | null;
          type: string | null;
          updated_at: string;
          usage: string;
          user_id: string;
          ville_nom: string | null;
        };
        ComputedFields: never;
        Insert: {
          adresse?: string | null;
          annee_construction?: number | null;
          ascenseur?: boolean | null;
          chauffage?: string | null;
          code_postal?: string | null;
          created_at?: string;
          etage?: number | null;
          id?: string;
          kind?: string | null;
          nom?: string | null;
          pieces?: number | null;
          statut?: string | null;
          surface_m2?: number | null;
          type?: string | null;
          updated_at?: string;
          usage: string;
          user_id: string;
          ville_nom?: string | null;
        };
        Update: {
          adresse?: string | null;
          annee_construction?: number | null;
          ascenseur?: boolean | null;
          chauffage?: string | null;
          code_postal?: string | null;
          created_at?: string;
          etage?: number | null;
          id?: string;
          kind?: string | null;
          nom?: string | null;
          pieces?: number | null;
          statut?: string | null;
          surface_m2?: number | null;
          type?: string | null;
          updated_at?: string;
          usage?: string;
          user_id?: string;
          ville_nom?: string | null;
        };
        Relationships: [];
      };
      client_ratings: {
        Row: {
          artisan_id: string;
          chantier_id: string;
          clarity: number;
          comment: string;
          created_at: string;
          id: string;
          particulier_id: string;
          payment: number;
          welcome: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          chantier_id: string;
          clarity: number;
          comment: string;
          created_at?: string;
          id?: string;
          particulier_id: string;
          payment: number;
          welcome: number;
        };
        Update: {
          artisan_id?: string;
          chantier_id?: string;
          clarity?: number;
          comment?: string;
          created_at?: string;
          id?: string;
          particulier_id?: string;
          payment?: number;
          welcome?: number;
        };
        Relationships: [
          {
            foreignKeyName: "client_ratings_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_ratings_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: true;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      client_reminder_settings: {
        Row: {
          acompte: boolean;
          artisan_id: string;
          avis: boolean;
          demarrage: boolean;
          rdv: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          acompte?: boolean;
          artisan_id: string;
          avis?: boolean;
          demarrage?: boolean;
          rdv?: boolean;
          updated_at?: string;
        };
        Update: {
          acompte?: boolean;
          artisan_id?: string;
          avis?: boolean;
          demarrage?: boolean;
          rdv?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "client_reminder_settings_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      clients: {
        Row: {
          adresse: string | null;
          archived_at: string | null;
          artisan_id: string;
          code_postal: string | null;
          company_name: string | null;
          created_at: string;
          email: string | null;
          first_name: string | null;
          id: string;
          import_id: string | null;
          kind: string;
          last_name: string | null;
          notes: string | null;
          phone: string | null;
          siren: string | null;
          updated_at: string;
          vat_number: string | null;
          ville_nom: string | null;
        };
        ComputedFields: never;
        Insert: {
          adresse?: string | null;
          archived_at?: string | null;
          artisan_id: string;
          code_postal?: string | null;
          company_name?: string | null;
          created_at?: string;
          email?: string | null;
          first_name?: string | null;
          id?: string;
          import_id?: string | null;
          kind?: string;
          last_name?: string | null;
          notes?: string | null;
          phone?: string | null;
          siren?: string | null;
          updated_at?: string;
          vat_number?: string | null;
          ville_nom?: string | null;
        };
        Update: {
          adresse?: string | null;
          archived_at?: string | null;
          artisan_id?: string;
          code_postal?: string | null;
          company_name?: string | null;
          created_at?: string;
          email?: string | null;
          first_name?: string | null;
          id?: string;
          import_id?: string | null;
          kind?: string;
          last_name?: string | null;
          notes?: string | null;
          phone?: string | null;
          siren?: string | null;
          updated_at?: string;
          vat_number?: string | null;
          ville_nom?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "clients_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "clients_import_id_fkey";
            columns: ["import_id"];
            isOneToOne: false;
            referencedRelation: "data_imports";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_alert_settings: {
        Row: {
          bloque_jours: number;
          fin_essai_jours: number;
          id: boolean;
          lien_jours: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          bloque_jours?: number;
          fin_essai_jours?: number;
          id?: boolean;
          lien_jours?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          bloque_jours?: number;
          fin_essai_jours?: number;
          id?: boolean;
          lien_jours?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      commercial_alert_snoozes: {
        Row: {
          commercial_id: string;
          subject: string;
          until: string;
        };
        ComputedFields: never;
        Insert: {
          commercial_id: string;
          subject: string;
          until: string;
        };
        Update: {
          commercial_id?: string;
          subject?: string;
          until?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_alert_snoozes_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_alerts_sent: {
        Row: {
          commercial_id: string;
          sent_at: string;
          subject: string;
        };
        ComputedFields: never;
        Insert: {
          commercial_id: string;
          sent_at?: string;
          subject: string;
        };
        Update: {
          commercial_id?: string;
          sent_at?: string;
          subject?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_alerts_sent_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_announcement_reads: {
        Row: {
          announcement_id: string;
          read_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          announcement_id: string;
          read_at?: string;
          user_id: string;
        };
        Update: {
          announcement_id?: string;
          read_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_announcement_reads_announcement_id_fkey";
            columns: ["announcement_id"];
            isOneToOne: false;
            referencedRelation: "commercial_announcements";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_announcements: {
        Row: {
          author_name: string | null;
          body: string;
          created_by: string | null;
          id: string;
          important: boolean;
          link_label: string | null;
          link_url: string | null;
          published_at: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          author_name?: string | null;
          body: string;
          created_by?: string | null;
          id?: string;
          important?: boolean;
          link_label?: string | null;
          link_url?: string | null;
          published_at?: string;
          title: string;
        };
        Update: {
          author_name?: string | null;
          body?: string;
          created_by?: string | null;
          id?: string;
          important?: boolean;
          link_label?: string | null;
          link_url?: string | null;
          published_at?: string;
          title?: string;
        };
        Relationships: [];
      };
      commercial_appointments: {
        Row: {
          address: string | null;
          city: string;
          commercial_id: string;
          created_at: string;
          email: string;
          first_name: string;
          id: string;
          kind: string;
          phone: string;
          postcode: string | null;
          reason: string;
          starts_at: string;
          status: string;
          trade: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          city: string;
          commercial_id: string;
          created_at?: string;
          email: string;
          first_name: string;
          id?: string;
          kind: string;
          phone: string;
          postcode?: string | null;
          reason: string;
          starts_at: string;
          status?: string;
          trade?: string | null;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          city?: string;
          commercial_id?: string;
          created_at?: string;
          email?: string;
          first_name?: string;
          id?: string;
          kind?: string;
          phone?: string;
          postcode?: string | null;
          reason?: string;
          starts_at?: string;
          status?: string;
          trade?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_appointments_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_attributions: {
        Row: {
          artisan_id: string;
          commercial_id: string;
          created_at: string;
          via: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          commercial_id: string;
          created_at?: string;
          via?: string;
        };
        Update: {
          artisan_id?: string;
          commercial_id?: string;
          created_at?: string;
          via?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_attributions_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_attributions_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_billing: {
        Row: {
          address: string;
          commercial_id: string;
          iban: string;
          invoice_prefix: string;
          legal_name: string;
          next_number: number;
          siret: string;
          updated_at: string;
          vat_mode: string;
          vat_number: string | null;
        };
        ComputedFields: never;
        Insert: {
          address: string;
          commercial_id: string;
          iban: string;
          invoice_prefix: string;
          legal_name: string;
          next_number?: number;
          siret: string;
          updated_at?: string;
          vat_mode: string;
          vat_number?: string | null;
        };
        Update: {
          address?: string;
          commercial_id?: string;
          iban?: string;
          invoice_prefix?: string;
          legal_name?: string;
          next_number?: number;
          siret?: string;
          updated_at?: string;
          vat_mode?: string;
          vat_number?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_billing_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: true;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_bonus_settings: {
        Row: {
          delai_validation_jours: number;
          id: boolean;
          objectif_valides_mois: number | null;
          prime_abonnement_centimes: number | null;
          prime_abonnement_entreprise_centimes: number | null;
          prime_abonnement_premium_centimes: number | null;
          prime_validation_centimes: number | null;
          prime_validation_pub_centimes: number | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          delai_validation_jours?: number;
          id?: boolean;
          objectif_valides_mois?: number | null;
          prime_abonnement_centimes?: number | null;
          prime_abonnement_entreprise_centimes?: number | null;
          prime_abonnement_premium_centimes?: number | null;
          prime_validation_centimes?: number | null;
          prime_validation_pub_centimes?: number | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          delai_validation_jours?: number;
          id?: boolean;
          objectif_valides_mois?: number | null;
          prime_abonnement_centimes?: number | null;
          prime_abonnement_entreprise_centimes?: number | null;
          prime_abonnement_premium_centimes?: number | null;
          prime_validation_centimes?: number | null;
          prime_validation_pub_centimes?: number | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      commercial_bonuses: {
        Row: {
          amount_cents: number | null;
          artisan_id: string | null;
          cancel_reason: string | null;
          celebrated_at: string | null;
          commercial_id: string;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["commercial_bonus_kind"];
          paid_at: string | null;
          payout_reference: string | null;
          statement_id: string | null;
          status: Database["public"]["Enums"]["commercial_bonus_status"];
          updated_at: string;
          validate_after: string;
          validated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_cents?: number | null;
          artisan_id?: string | null;
          cancel_reason?: string | null;
          celebrated_at?: string | null;
          commercial_id: string;
          created_at?: string;
          id?: string;
          kind: Database["public"]["Enums"]["commercial_bonus_kind"];
          paid_at?: string | null;
          payout_reference?: string | null;
          statement_id?: string | null;
          status?: Database["public"]["Enums"]["commercial_bonus_status"];
          updated_at?: string;
          validate_after: string;
          validated_at?: string | null;
        };
        Update: {
          amount_cents?: number | null;
          artisan_id?: string | null;
          cancel_reason?: string | null;
          celebrated_at?: string | null;
          commercial_id?: string;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["commercial_bonus_kind"];
          paid_at?: string | null;
          payout_reference?: string | null;
          statement_id?: string | null;
          status?: Database["public"]["Enums"]["commercial_bonus_status"];
          updated_at?: string;
          validate_after?: string;
          validated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_bonuses_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_bonuses_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_bonuses_statement_id_fkey";
            columns: ["statement_id"];
            isOneToOne: false;
            referencedRelation: "commercial_statements";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_booklets: {
        Row: {
          artisan_id: string | null;
          channel: string;
          commercial_id: string;
          company: string;
          contact: string | null;
          created_at: string;
          expires_at: string;
          first_opened_at: string | null;
          id: string;
          last_opened_at: string | null;
          opens: number;
          prospect_id: string | null;
          token: string;
          trade: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id?: string | null;
          channel: string;
          commercial_id: string;
          company: string;
          contact?: string | null;
          created_at?: string;
          expires_at?: string;
          first_opened_at?: string | null;
          id?: string;
          last_opened_at?: string | null;
          opens?: number;
          prospect_id?: string | null;
          token?: string;
          trade?: string | null;
        };
        Update: {
          artisan_id?: string | null;
          channel?: string;
          commercial_id?: string;
          company?: string;
          contact?: string | null;
          created_at?: string;
          expires_at?: string;
          first_opened_at?: string | null;
          id?: string;
          last_opened_at?: string | null;
          opens?: number;
          prospect_id?: string | null;
          token?: string;
          trade?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_booklets_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_booklets_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_booklets_prospect_id_fkey";
            columns: ["prospect_id"];
            isOneToOne: false;
            referencedRelation: "prospects";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_candidates: {
        Row: {
          attendance: string | null;
          availability: string;
          booked_at: string | null;
          booking_token: string;
          callback_requested: boolean;
          consent_at: string;
          created_at: string;
          cv_path: string | null;
          email: string;
          experience: string;
          first_name: string;
          id: string;
          interview_grid: NonNullable<Json>;
          interview_notes: string | null;
          interviewed_at: string | null;
          interviewed_by: string | null;
          last_contact_at: string;
          last_name: string;
          legal_status: string;
          linkedin_url: string | null;
          meeting_id: string | null;
          motivation: string | null;
          phone: string;
          sector: string;
          sees_artisans: boolean;
          source: string;
          stage: string;
          test_persona: string | null;
          test_review: Json | null;
          test_score: number | null;
          tested_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          attendance?: string | null;
          availability: string;
          booked_at?: string | null;
          booking_token?: string;
          callback_requested?: boolean;
          consent_at?: string;
          created_at?: string;
          cv_path?: string | null;
          email: string;
          experience: string;
          first_name: string;
          id?: string;
          interview_grid?: NonNullable<Json>;
          interview_notes?: string | null;
          interviewed_at?: string | null;
          interviewed_by?: string | null;
          last_contact_at?: string;
          last_name: string;
          legal_status: string;
          linkedin_url?: string | null;
          meeting_id?: string | null;
          motivation?: string | null;
          phone: string;
          sector: string;
          sees_artisans: boolean;
          source: string;
          stage?: string;
          test_persona?: string | null;
          test_review?: Json | null;
          test_score?: number | null;
          tested_at?: string | null;
          updated_at?: string;
        };
        Update: {
          attendance?: string | null;
          availability?: string;
          booked_at?: string | null;
          booking_token?: string;
          callback_requested?: boolean;
          consent_at?: string;
          created_at?: string;
          cv_path?: string | null;
          email?: string;
          experience?: string;
          first_name?: string;
          id?: string;
          interview_grid?: NonNullable<Json>;
          interview_notes?: string | null;
          interviewed_at?: string | null;
          interviewed_by?: string | null;
          last_contact_at?: string;
          last_name?: string;
          legal_status?: string;
          linkedin_url?: string | null;
          meeting_id?: string | null;
          motivation?: string | null;
          phone?: string;
          sector?: string;
          sees_artisans?: boolean;
          source?: string;
          stage?: string;
          test_persona?: string | null;
          test_review?: Json | null;
          test_score?: number | null;
          tested_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_candidates_meeting_id_fkey";
            columns: ["meeting_id"];
            isOneToOne: false;
            referencedRelation: "recruitment_meetings";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_challenges: {
        Row: {
          created_at: string;
          created_by: string | null;
          ended_at: string | null;
          ends_on: string;
          id: string;
          reward: string | null;
          starts_on: string;
          target: number;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          ended_at?: string | null;
          ends_on: string;
          id?: string;
          reward?: string | null;
          starts_on: string;
          target: number;
          title: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          ended_at?: string | null;
          ends_on?: string;
          id?: string;
          reward?: string | null;
          starts_on?: string;
          target?: number;
          title?: string;
        };
        Relationships: [];
      };
      commercial_coach_settings: {
        Row: {
          id: boolean;
          monthly_budget_cents: number;
          phone_searches_day: number;
          tips_requested_week: string | null;
          updated_at: string;
          updated_by: string | null;
          voice_minutes_day: number;
        };
        ComputedFields: never;
        Insert: {
          id?: boolean;
          monthly_budget_cents?: number;
          phone_searches_day?: number;
          tips_requested_week?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          voice_minutes_day?: number;
        };
        Update: {
          id?: boolean;
          monthly_budget_cents?: number;
          phone_searches_day?: number;
          tips_requested_week?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          voice_minutes_day?: number;
        };
        Relationships: [];
      };
      commercial_coach_usage: {
        Row: {
          commercial_id: string;
          cost_millicents: number;
          created_at: string;
          id: string;
          tool: string;
          units: number;
        };
        ComputedFields: never;
        Insert: {
          commercial_id: string;
          cost_millicents: number;
          created_at?: string;
          id?: string;
          tool: string;
          units: number;
        };
        Update: {
          commercial_id?: string;
          cost_millicents?: number;
          created_at?: string;
          id?: string;
          tool?: string;
          units?: number;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_coach_usage_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_demo: {
        Row: {
          enabled: boolean;
          id: boolean;
          key: string;
          rotated_at: string;
        };
        ComputedFields: never;
        Insert: {
          enabled?: boolean;
          id?: boolean;
          key: string;
          rotated_at?: string;
        };
        Update: {
          enabled?: boolean;
          id?: boolean;
          key?: string;
          rotated_at?: string;
        };
        Relationships: [];
      };
      commercial_events: {
        Row: {
          artisan_id: string | null;
          commercial_id: string;
          created_at: string;
          id: string;
          kind: string;
          minutes: number;
          note: string | null;
          outcome: Database["public"]["Enums"]["tour_outcome"] | null;
          outcome_at: string | null;
          place: string | null;
          previous_at: string | null;
          previous_status: Database["public"]["Enums"]["prospect_status"] | null;
          prospect_id: string | null;
          replaced_id: string | null;
          starts_at: string;
          status: string;
          title: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id?: string | null;
          commercial_id: string;
          created_at?: string;
          id?: string;
          kind: string;
          minutes: number;
          note?: string | null;
          outcome?: Database["public"]["Enums"]["tour_outcome"] | null;
          outcome_at?: string | null;
          place?: string | null;
          previous_at?: string | null;
          previous_status?: Database["public"]["Enums"]["prospect_status"] | null;
          prospect_id?: string | null;
          replaced_id?: string | null;
          starts_at: string;
          status?: string;
          title?: string | null;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string | null;
          commercial_id?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          minutes?: number;
          note?: string | null;
          outcome?: Database["public"]["Enums"]["tour_outcome"] | null;
          outcome_at?: string | null;
          place?: string | null;
          previous_at?: string | null;
          previous_status?: Database["public"]["Enums"]["prospect_status"] | null;
          prospect_id?: string | null;
          replaced_id?: string | null;
          starts_at?: string;
          status?: string;
          title?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_events_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_events_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_events_prospect_id_fkey";
            columns: ["prospect_id"];
            isOneToOne: false;
            referencedRelation: "prospects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_events_replaced_id_fkey";
            columns: ["replaced_id"];
            isOneToOne: false;
            referencedRelation: "commercial_events";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_formation_results: {
        Row: {
          commercial_id: string;
          created_at: string;
          module: string;
          score: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          commercial_id: string;
          created_at?: string;
          module: string;
          score: number;
          updated_at?: string;
        };
        Update: {
          commercial_id?: string;
          created_at?: string;
          module?: string;
          score?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_formation_results_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_hot_contacts: {
        Row: {
          artisan_id: string | null;
          city: string | null;
          claimed_at: string | null;
          claimed_by: string | null;
          company: string | null;
          created_at: string;
          done_at: string | null;
          email: string | null;
          first_name: string | null;
          id: string;
          offered_at: string;
          phone: string | null;
          postal_code: string | null;
          sector_commercials: string[];
          source: string;
          ticket_id: string | null;
          trade: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id?: string | null;
          city?: string | null;
          claimed_at?: string | null;
          claimed_by?: string | null;
          company?: string | null;
          created_at?: string;
          done_at?: string | null;
          email?: string | null;
          first_name?: string | null;
          id?: string;
          offered_at?: string;
          phone?: string | null;
          postal_code?: string | null;
          sector_commercials?: string[];
          source: string;
          ticket_id?: string | null;
          trade?: string | null;
        };
        Update: {
          artisan_id?: string | null;
          city?: string | null;
          claimed_at?: string | null;
          claimed_by?: string | null;
          company?: string | null;
          created_at?: string;
          done_at?: string | null;
          email?: string | null;
          first_name?: string | null;
          id?: string;
          offered_at?: string;
          phone?: string | null;
          postal_code?: string | null;
          sector_commercials?: string[];
          source?: string;
          ticket_id?: string | null;
          trade?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_hot_contacts_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_hot_contacts_claimed_by_fkey";
            columns: ["claimed_by"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_hot_contacts_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: true;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_invoices: {
        Row: {
          commercial_id: string;
          file_path: string | null;
          id: string;
          issued_at: string;
          mode: string;
          number: string | null;
          paid_at: string | null;
          payout_reference: string | null;
          seller: Json | null;
          statement_id: string;
          total_ht_cents: number;
          total_ttc_cents: number | null;
          vat_cents: number | null;
          vat_mode: string | null;
        };
        ComputedFields: never;
        Insert: {
          commercial_id: string;
          file_path?: string | null;
          id?: string;
          issued_at?: string;
          mode: string;
          number?: string | null;
          paid_at?: string | null;
          payout_reference?: string | null;
          seller?: Json | null;
          statement_id: string;
          total_ht_cents: number;
          total_ttc_cents?: number | null;
          vat_cents?: number | null;
          vat_mode?: string | null;
        };
        Update: {
          commercial_id?: string;
          file_path?: string | null;
          id?: string;
          issued_at?: string;
          mode?: string;
          number?: string | null;
          paid_at?: string | null;
          payout_reference?: string | null;
          seller?: Json | null;
          statement_id?: string;
          total_ht_cents?: number;
          total_ttc_cents?: number | null;
          vat_cents?: number | null;
          vat_mode?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_invoices_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_invoices_statement_id_fkey";
            columns: ["statement_id"];
            isOneToOne: true;
            referencedRelation: "commercial_statements";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_onboarding: {
        Row: {
          badge_vu_le: string | null;
          commercial_id: string;
          contrat_depose_le: string | null;
          contrat_path: string | null;
          contrat_signe_le: string | null;
          ecran_installe_le: string | null;
          rib_depose_le: string | null;
          rib_path: string | null;
          rsac_greffe: string | null;
          rsac_numero: string | null;
          updated_at: string;
          urssaf_deposee_le: string | null;
          urssaf_path: string | null;
          urssaf_rappel_le: string | null;
        };
        ComputedFields: never;
        Insert: {
          badge_vu_le?: string | null;
          commercial_id: string;
          contrat_depose_le?: string | null;
          contrat_path?: string | null;
          contrat_signe_le?: string | null;
          ecran_installe_le?: string | null;
          rib_depose_le?: string | null;
          rib_path?: string | null;
          rsac_greffe?: string | null;
          rsac_numero?: string | null;
          updated_at?: string;
          urssaf_deposee_le?: string | null;
          urssaf_path?: string | null;
          urssaf_rappel_le?: string | null;
        };
        Update: {
          badge_vu_le?: string | null;
          commercial_id?: string;
          contrat_depose_le?: string | null;
          contrat_path?: string | null;
          contrat_signe_le?: string | null;
          ecran_installe_le?: string | null;
          rib_depose_le?: string | null;
          rib_path?: string | null;
          rsac_greffe?: string | null;
          rsac_numero?: string | null;
          updated_at?: string;
          urssaf_deposee_le?: string | null;
          urssaf_path?: string | null;
          urssaf_rappel_le?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_onboarding_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: true;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_statements: {
        Row: {
          commercial_id: string;
          id: string;
          issued_at: string;
          period_end: string;
          period_start: string;
          total_cents: number;
        };
        ComputedFields: never;
        Insert: {
          commercial_id: string;
          id?: string;
          issued_at?: string;
          period_end: string;
          period_start: string;
          total_cents: number;
        };
        Update: {
          commercial_id?: string;
          id?: string;
          issued_at?: string;
          period_end?: string;
          period_start?: string;
          total_cents?: number;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_statements_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_tasks: {
        Row: {
          action: string | null;
          artisan_id: string | null;
          commercial_id: string;
          created_at: string;
          detail: string | null;
          done_at: string | null;
          due_on: string;
          id: string;
          prospect_id: string | null;
          source: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          action?: string | null;
          artisan_id?: string | null;
          commercial_id: string;
          created_at?: string;
          detail?: string | null;
          done_at?: string | null;
          due_on: string;
          id?: string;
          prospect_id?: string | null;
          source?: string;
          title: string;
        };
        Update: {
          action?: string | null;
          artisan_id?: string | null;
          commercial_id?: string;
          created_at?: string;
          detail?: string | null;
          done_at?: string | null;
          due_on?: string;
          id?: string;
          prospect_id?: string | null;
          source?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_tasks_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_tasks_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_tasks_prospect_id_fkey";
            columns: ["prospect_id"];
            isOneToOne: false;
            referencedRelation: "prospects";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_todo_marks: {
        Row: {
          commercial_id: string;
          done_at: string;
          previous_at: string;
          previous_status: Database["public"]["Enums"]["prospect_status"];
          prospect_id: string;
        };
        ComputedFields: never;
        Insert: {
          commercial_id: string;
          done_at?: string;
          previous_at: string;
          previous_status: Database["public"]["Enums"]["prospect_status"];
          prospect_id: string;
        };
        Update: {
          commercial_id?: string;
          done_at?: string;
          previous_at?: string;
          previous_status?: Database["public"]["Enums"]["prospect_status"];
          prospect_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_todo_marks_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_todo_marks_prospect_id_fkey";
            columns: ["prospect_id"];
            isOneToOne: false;
            referencedRelation: "prospects";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_tour_stops: {
        Row: {
          outcome: Database["public"]["Enums"]["tour_outcome"] | null;
          position: number;
          prospect_id: string;
          suivi_cree: boolean;
          tour_id: string;
          visited_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          outcome?: Database["public"]["Enums"]["tour_outcome"] | null;
          position: number;
          prospect_id: string;
          suivi_cree?: boolean;
          tour_id: string;
          visited_at?: string | null;
        };
        Update: {
          outcome?: Database["public"]["Enums"]["tour_outcome"] | null;
          position?: number;
          prospect_id?: string;
          suivi_cree?: boolean;
          tour_id?: string;
          visited_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_tour_stops_prospect_id_fkey";
            columns: ["prospect_id"];
            isOneToOne: false;
            referencedRelation: "prospects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_tour_stops_tour_id_fkey";
            columns: ["tour_id"];
            isOneToOne: false;
            referencedRelation: "commercial_tours";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_tours: {
        Row: {
          commercial_id: string;
          created_at: string;
          distance_m: number;
          duree: string;
          ended_at: string | null;
          id: string;
          metiers: string[];
          planned_at: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          commercial_id: string;
          created_at?: string;
          distance_m: number;
          duree: string;
          ended_at?: string | null;
          id?: string;
          metiers?: string[];
          planned_at?: string | null;
          status?: string;
        };
        Update: {
          commercial_id?: string;
          created_at?: string;
          distance_m?: number;
          duree?: string;
          ended_at?: string | null;
          id?: string;
          metiers?: string[];
          planned_at?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_tours_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_trainings: {
        Row: {
          commercial_id: string;
          created_at: string;
          id: string;
          persona: string;
          score: number;
          turns: number;
        };
        ComputedFields: never;
        Insert: {
          commercial_id: string;
          created_at?: string;
          id?: string;
          persona: string;
          score: number;
          turns: number;
        };
        Update: {
          commercial_id?: string;
          created_at?: string;
          id?: string;
          persona?: string;
          score?: number;
          turns?: number;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_trainings_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_weekly_tips: {
        Row: {
          commercial_id: string;
          created_at: string;
          feedback: string | null;
          stats: NonNullable<Json>;
          tips: NonNullable<Json>;
          week_start: string;
        };
        ComputedFields: never;
        Insert: {
          commercial_id: string;
          created_at?: string;
          feedback?: string | null;
          stats?: NonNullable<Json>;
          tips?: NonNullable<Json>;
          week_start: string;
        };
        Update: {
          commercial_id?: string;
          created_at?: string;
          feedback?: string | null;
          stats?: NonNullable<Json>;
          tips?: NonNullable<Json>;
          week_start?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_weekly_tips_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
        ];
      };
      commercial_words: {
        Row: {
          artisan_id: string | null;
          author: string;
          body: string | null;
          commercial_id: string;
          company: string | null;
          consent_at: string | null;
          created_at: string;
          created_by: string | null;
          hidden_at: string | null;
          id: string;
          kind: string;
          seen_at: string | null;
          token: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id?: string | null;
          author: string;
          body?: string | null;
          commercial_id: string;
          company?: string | null;
          consent_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          hidden_at?: string | null;
          id?: string;
          kind: string;
          seen_at?: string | null;
          token?: string | null;
        };
        Update: {
          artisan_id?: string | null;
          author?: string;
          body?: string | null;
          commercial_id?: string;
          company?: string | null;
          consent_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          hidden_at?: string | null;
          id?: string;
          kind?: string;
          seen_at?: string | null;
          token?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_words_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_words_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
        ];
      };
      commercials: {
        Row: {
          code: string;
          compte_essai: boolean;
          created_at: string;
          created_by: string | null;
          emploi: string;
          id: string;
          nom: string;
          responsable: boolean;
          rythme_raison: string | null;
          rythme_semaine: number | null;
          status: Database["public"]["Enums"]["commercial_status"];
          updated_at: string;
          user_id: string | null;
          zone_codes_postaux: string[];
        };
        ComputedFields: never;
        Insert: {
          code: string;
          compte_essai?: boolean;
          created_at?: string;
          created_by?: string | null;
          emploi?: string;
          id?: string;
          nom: string;
          responsable?: boolean;
          rythme_raison?: string | null;
          rythme_semaine?: number | null;
          status?: Database["public"]["Enums"]["commercial_status"];
          updated_at?: string;
          user_id?: string | null;
          zone_codes_postaux?: string[];
        };
        Update: {
          code?: string;
          compte_essai?: boolean;
          created_at?: string;
          created_by?: string | null;
          emploi?: string;
          id?: string;
          nom?: string;
          responsable?: boolean;
          rythme_raison?: string | null;
          rythme_semaine?: number | null;
          status?: Database["public"]["Enums"]["commercial_status"];
          updated_at?: string;
          user_id?: string | null;
          zone_codes_postaux?: string[];
        };
        Relationships: [];
      };
      communes: {
        Row: {
          code_insee: string;
          created_at: string;
          departement: string;
          location: unknown;
          nom: string;
          ordre: number;
          pilote: boolean;
          slug: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code_insee: string;
          created_at?: string;
          departement: string;
          location: unknown;
          nom: string;
          ordre?: number;
          pilote?: boolean;
          slug: string;
          updated_at?: string;
        };
        Update: {
          code_insee?: string;
          created_at?: string;
          departement?: string;
          location?: unknown;
          nom?: string;
          ordre?: number;
          pilote?: boolean;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      conversation_blocks: {
        Row: {
          artisan_id: string;
          blocked_by: string;
          created_at: string;
          created_by: string | null;
          id: string;
          particulier_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          blocked_by: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          particulier_id: string;
        };
        Update: {
          artisan_id?: string;
          blocked_by?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          particulier_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversation_blocks_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      credit_note_number_counters: {
        Row: {
          artisan_id: string;
          created_at: string;
          last_number: number;
          updated_at: string;
          year: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          last_number: number;
          updated_at?: string;
          year: number;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          last_number?: number;
          updated_at?: string;
          year?: number;
        };
        Relationships: [
          {
            foreignKeyName: "credit_note_number_counters_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      data_import_files: {
        Row: {
          answers: NonNullable<Json>;
          artisan_id: string;
          chantier_id: string | null;
          created_at: string;
          done_lines: number[];
          id: string;
          import_id: string;
          kind: string | null;
          lot: string;
          name: string;
          path: string;
          reading: Json | null;
          reason: string | null;
          size_bytes: number;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          answers?: NonNullable<Json>;
          artisan_id: string;
          chantier_id?: string | null;
          created_at?: string;
          done_lines?: number[];
          id?: string;
          import_id: string;
          kind?: string | null;
          lot: string;
          name: string;
          path: string;
          reading?: Json | null;
          reason?: string | null;
          size_bytes: number;
          status?: string;
          updated_at?: string;
        };
        Update: {
          answers?: NonNullable<Json>;
          artisan_id?: string;
          chantier_id?: string | null;
          created_at?: string;
          done_lines?: number[];
          id?: string;
          import_id?: string;
          kind?: string | null;
          lot?: string;
          name?: string;
          path?: string;
          reading?: Json | null;
          reason?: string | null;
          size_bytes?: number;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "data_import_files_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "data_import_files_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "data_import_files_import_id_fkey";
            columns: ["import_id"];
            isOneToOne: false;
            referencedRelation: "data_imports";
            referencedColumns: ["id"];
          },
        ];
      };
      data_imports: {
        Row: {
          answers: NonNullable<Json>;
          artisan_id: string;
          counts: NonNullable<Json>;
          created_at: string;
          finished_at: string | null;
          id: string;
          replaced: NonNullable<Json>;
          source: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          answers?: NonNullable<Json>;
          artisan_id: string;
          counts?: NonNullable<Json>;
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          replaced?: NonNullable<Json>;
          source: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          answers?: NonNullable<Json>;
          artisan_id?: string;
          counts?: NonNullable<Json>;
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          replaced?: NonNullable<Json>;
          source?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "data_imports_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      departements: {
        Row: {
          code: string;
          created_at: string;
          nom: string;
          region_code: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          nom: string;
          region_code: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          nom?: string;
          region_code?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "departements_region_code_fkey";
            columns: ["region_code"];
            isOneToOne: false;
            referencedRelation: "regions";
            referencedColumns: ["code"];
          },
        ];
      };
      einvoice_connection_tokens: {
        Row: {
          access_expires_at: string | null;
          access_token_enc: string | null;
          artisan_id: string;
          refresh_token_enc: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          access_expires_at?: string | null;
          access_token_enc?: string | null;
          artisan_id: string;
          refresh_token_enc: string;
          updated_at?: string;
        };
        Update: {
          access_expires_at?: string | null;
          access_token_enc?: string | null;
          artisan_id?: string;
          refresh_token_enc?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "einvoice_connection_tokens_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "einvoice_connections";
            referencedColumns: ["artisan_id"];
          },
        ];
      };
      einvoice_connections: {
        Row: {
          artisan_id: string;
          company_id: number | null;
          company_name: string | null;
          company_number: string | null;
          connected_at: string;
          connected_by: string | null;
          directory_identifier: string | null;
          disconnected_at: string | null;
          emission_event_cursor: number;
          env: string;
          ereporting_by: string | null;
          ereporting_error: string | null;
          ereporting_error_at: string | null;
          ereporting_set_at: string | null;
          ereporting_set_by: string | null;
          ereporting_since: string | null;
          keep_elsewhere: boolean;
          last_declaration_at: string | null;
          last_declaration_period_end: string | null;
          last_declaration_status: string | null;
          last_error: string | null;
          last_error_at: string | null;
          last_invoice_id: number;
          last_sync_at: string | null;
          platform: string;
          status: string;
          updated_at: string;
          vat_pushed: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          company_id?: number | null;
          company_name?: string | null;
          company_number?: string | null;
          connected_at?: string;
          connected_by?: string | null;
          directory_identifier?: string | null;
          disconnected_at?: string | null;
          emission_event_cursor?: number;
          env: string;
          ereporting_by?: string | null;
          ereporting_error?: string | null;
          ereporting_error_at?: string | null;
          ereporting_set_at?: string | null;
          ereporting_set_by?: string | null;
          ereporting_since?: string | null;
          keep_elsewhere?: boolean;
          last_declaration_at?: string | null;
          last_declaration_period_end?: string | null;
          last_declaration_status?: string | null;
          last_error?: string | null;
          last_error_at?: string | null;
          last_invoice_id?: number;
          last_sync_at?: string | null;
          platform?: string;
          status: string;
          updated_at?: string;
          vat_pushed?: string | null;
        };
        Update: {
          artisan_id?: string;
          company_id?: number | null;
          company_name?: string | null;
          company_number?: string | null;
          connected_at?: string;
          connected_by?: string | null;
          directory_identifier?: string | null;
          disconnected_at?: string | null;
          emission_event_cursor?: number;
          env?: string;
          ereporting_by?: string | null;
          ereporting_error?: string | null;
          ereporting_error_at?: string | null;
          ereporting_set_at?: string | null;
          ereporting_set_by?: string | null;
          ereporting_since?: string | null;
          keep_elsewhere?: boolean;
          last_declaration_at?: string | null;
          last_declaration_period_end?: string | null;
          last_declaration_status?: string | null;
          last_error?: string | null;
          last_error_at?: string | null;
          last_invoice_id?: number;
          last_sync_at?: string | null;
          platform?: string;
          status?: string;
          updated_at?: string;
          vat_pushed?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "einvoice_connections_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      einvoice_emissions: {
        Row: {
          artisan_id: string;
          attempts: number;
          client_note: string | null;
          created_at: string;
          encaissee_sent_at: string | null;
          invoice_id: string;
          last_error: string | null;
          platform_invoice_id: number | null;
          reason_code: string | null;
          recipient: string | null;
          sent_at: string | null;
          state: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          attempts?: number;
          client_note?: string | null;
          created_at?: string;
          encaissee_sent_at?: string | null;
          invoice_id: string;
          last_error?: string | null;
          platform_invoice_id?: number | null;
          reason_code?: string | null;
          recipient?: string | null;
          sent_at?: string | null;
          state: string;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          attempts?: number;
          client_note?: string | null;
          created_at?: string;
          encaissee_sent_at?: string | null;
          invoice_id?: string;
          last_error?: string | null;
          platform_invoice_id?: number | null;
          reason_code?: string | null;
          recipient?: string | null;
          sent_at?: string | null;
          state?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "einvoice_emissions_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "einvoice_emissions_invoice_id_fkey";
            columns: ["invoice_id"];
            isOneToOne: true;
            referencedRelation: "invoices";
            referencedColumns: ["id"];
          },
        ];
      };
      einvoice_oauth_states: {
        Row: {
          artisan_id: string;
          code_verifier_enc: string;
          created_at: string;
          from_app: boolean;
          return_origin: string;
          state_hash: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          code_verifier_enc: string;
          created_at?: string;
          from_app?: boolean;
          return_origin: string;
          state_hash: string;
          user_id: string;
        };
        Update: {
          artisan_id?: string;
          code_verifier_enc?: string;
          created_at?: string;
          from_app?: boolean;
          return_origin?: string;
          state_hash?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "einvoice_oauth_states_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      einvoice_reports: {
        Row: {
          artisan_id: string;
          attempts: number;
          created_at: string;
          data_status: string | null;
          external_id: string;
          invoice_id: string | null;
          kind: string;
          last_error: string | null;
          platform_id: number | null;
          report_date: string;
          sent_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          attempts?: number;
          created_at?: string;
          data_status?: string | null;
          external_id: string;
          invoice_id?: string | null;
          kind: string;
          last_error?: string | null;
          platform_id?: number | null;
          report_date: string;
          sent_at?: string | null;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          attempts?: number;
          created_at?: string;
          data_status?: string | null;
          external_id?: string;
          invoice_id?: string | null;
          kind?: string;
          last_error?: string | null;
          platform_id?: number | null;
          report_date?: string;
          sent_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "einvoice_reports_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "einvoice_reports_invoice_id_fkey";
            columns: ["invoice_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["id"];
          },
        ];
      };
      expense_email_receipts: {
        Row: {
          artisan_id: string;
          attachment_id: string;
          created_at: string;
          email_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          attachment_id: string;
          created_at?: string;
          email_id: string;
        };
        Update: {
          artisan_id?: string;
          attachment_id?: string;
          created_at?: string;
          email_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "expense_email_receipts_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      expense_inbound_addresses: {
        Row: {
          artisan_id: string;
          created_at: string;
          local_part: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          local_part: string;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          local_part?: string;
        };
        Relationships: [
          {
            foreignKeyName: "expense_inbound_addresses_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      expense_lines: {
        Row: {
          designation: string;
          expense_id: string;
          id: string;
          position: number;
          quantity_milli: number | null;
          reference: string | null;
          total_ht_cents: number | null;
          unit: Database["public"]["Enums"]["quote_unit"] | null;
          unit_price_ht_cents: number | null;
        };
        ComputedFields: never;
        Insert: {
          designation: string;
          expense_id: string;
          id?: string;
          position: number;
          quantity_milli?: number | null;
          reference?: string | null;
          total_ht_cents?: number | null;
          unit?: Database["public"]["Enums"]["quote_unit"] | null;
          unit_price_ht_cents?: number | null;
        };
        Update: {
          designation?: string;
          expense_id?: string;
          id?: string;
          position?: number;
          quantity_milli?: number | null;
          reference?: string | null;
          total_ht_cents?: number | null;
          unit?: Database["public"]["Enums"]["quote_unit"] | null;
          unit_price_ht_cents?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "expense_lines_expense_id_fkey";
            columns: ["expense_id"];
            isOneToOne: false;
            referencedRelation: "expenses";
            referencedColumns: ["id"];
          },
        ];
      };
      expense_pieces: {
        Row: {
          artisan_id: string;
          category: Database["public"]["Enums"]["expense_category"] | null;
          chantier_hint: Json | null;
          chantier_id: string | null;
          created_at: string;
          document_mime: string;
          document_path: string;
          due_on: string | null;
          id: string;
          is_read: boolean;
          issued_on: string | null;
          kind: Database["public"]["Enums"]["expense_kind"] | null;
          lines: NonNullable<Json>;
          note: string | null;
          paid: boolean;
          reference: string | null;
          sender_first_name: string | null;
          sent_by: string | null;
          source: Database["public"]["Enums"]["expense_piece_source"];
          supplier_name: string | null;
          title: string | null;
          total_ht_cents: number | null;
          total_tva_cents: number | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          category?: Database["public"]["Enums"]["expense_category"] | null;
          chantier_hint?: Json | null;
          chantier_id?: string | null;
          created_at?: string;
          document_mime: string;
          document_path: string;
          due_on?: string | null;
          id?: string;
          is_read?: boolean;
          issued_on?: string | null;
          kind?: Database["public"]["Enums"]["expense_kind"] | null;
          lines?: NonNullable<Json>;
          note?: string | null;
          paid?: boolean;
          reference?: string | null;
          sender_first_name?: string | null;
          sent_by?: string | null;
          source: Database["public"]["Enums"]["expense_piece_source"];
          supplier_name?: string | null;
          title?: string | null;
          total_ht_cents?: number | null;
          total_tva_cents?: number | null;
        };
        Update: {
          artisan_id?: string;
          category?: Database["public"]["Enums"]["expense_category"] | null;
          chantier_hint?: Json | null;
          chantier_id?: string | null;
          created_at?: string;
          document_mime?: string;
          document_path?: string;
          due_on?: string | null;
          id?: string;
          is_read?: boolean;
          issued_on?: string | null;
          kind?: Database["public"]["Enums"]["expense_kind"] | null;
          lines?: NonNullable<Json>;
          note?: string | null;
          paid?: boolean;
          reference?: string | null;
          sender_first_name?: string | null;
          sent_by?: string | null;
          source?: Database["public"]["Enums"]["expense_piece_source"];
          supplier_name?: string | null;
          title?: string | null;
          total_ht_cents?: number | null;
          total_tva_cents?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "expense_pieces_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expense_pieces_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      expenses: {
        Row: {
          artisan_id: string;
          category: Database["public"]["Enums"]["expense_category"] | null;
          chantier_id: string | null;
          created_at: string;
          document_mime: string | null;
          document_path: string | null;
          due_on: string | null;
          id: string;
          issued_on: string;
          kind: Database["public"]["Enums"]["expense_kind"];
          notes: string | null;
          origin: Database["public"]["Enums"]["expense_origin"];
          paid_on: string | null;
          reference: string | null;
          supplier_name: string | null;
          title: string;
          total_ht_cents: number;
          total_ttc_cents: number | null;
          total_tva_cents: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          category?: Database["public"]["Enums"]["expense_category"] | null;
          chantier_id?: string | null;
          created_at?: string;
          document_mime?: string | null;
          document_path?: string | null;
          due_on?: string | null;
          id?: string;
          issued_on: string;
          kind?: Database["public"]["Enums"]["expense_kind"];
          notes?: string | null;
          origin?: Database["public"]["Enums"]["expense_origin"];
          paid_on?: string | null;
          reference?: string | null;
          supplier_name?: string | null;
          title: string;
          total_ht_cents: number;
          total_ttc_cents?: never;
          total_tva_cents: number;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          category?: Database["public"]["Enums"]["expense_category"] | null;
          chantier_id?: string | null;
          created_at?: string;
          document_mime?: string | null;
          document_path?: string | null;
          due_on?: string | null;
          id?: string;
          issued_on?: string;
          kind?: Database["public"]["Enums"]["expense_kind"];
          notes?: string | null;
          origin?: Database["public"]["Enums"]["expense_origin"];
          paid_on?: string | null;
          reference?: string | null;
          supplier_name?: string | null;
          title?: string;
          total_ht_cents?: number;
          total_ttc_cents?: never;
          total_tva_cents?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "expenses_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      gamification_levels: {
        Row: {
          level: number;
          reward: string | null;
          reward_detail: string | null;
          xp_min: number;
        };
        ComputedFields: never;
        Insert: {
          level: number;
          reward?: string | null;
          reward_detail?: string | null;
          xp_min: number;
        };
        Update: {
          level?: number;
          reward?: string | null;
          reward_detail?: string | null;
          xp_min?: number;
        };
        Relationships: [];
      };
      gamification_objectives: {
        Row: {
          active: boolean;
          code: string;
          description: string;
          metric: string;
          position: number;
          target: number;
          title: string;
          xp: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          code: string;
          description: string;
          metric: string;
          position?: number;
          target: number;
          title: string;
          xp: number;
        };
        Update: {
          active?: boolean;
          code?: string;
          description?: string;
          metric?: string;
          position?: number;
          target?: number;
          title?: string;
          xp?: number;
        };
        Relationships: [];
      };
      help_notes: {
        Row: {
          artisan_id: string;
          author_id: string | null;
          body: string;
          created_at: string;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          author_id?: string | null;
          body: string;
          created_at?: string;
          id?: string;
        };
        Update: {
          artisan_id?: string;
          author_id?: string | null;
          body?: string;
          created_at?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "help_notes_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      help_requests: {
        Row: {
          artisan_id: string;
          attempts: number;
          auto_close: boolean;
          channel: string;
          closed_at: string | null;
          closed_reason: string | null;
          created_at: string;
          due_at: string;
          handled_by: string | null;
          hidden_until: string | null;
          id: string;
          last_attempt_at: string | null;
          origin: string;
          phone: string | null;
          status: string;
          step: string | null;
          wished_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          attempts?: number;
          auto_close?: boolean;
          channel: string;
          closed_at?: string | null;
          closed_reason?: string | null;
          created_at?: string;
          due_at?: string;
          handled_by?: string | null;
          hidden_until?: string | null;
          id?: string;
          last_attempt_at?: string | null;
          origin?: string;
          phone?: string | null;
          status?: string;
          step?: string | null;
          wished_at?: string | null;
        };
        Update: {
          artisan_id?: string;
          attempts?: number;
          auto_close?: boolean;
          channel?: string;
          closed_at?: string | null;
          closed_reason?: string | null;
          created_at?: string;
          due_at?: string;
          handled_by?: string | null;
          hidden_until?: string | null;
          id?: string;
          last_attempt_at?: string | null;
          origin?: string;
          phone?: string | null;
          status?: string;
          step?: string | null;
          wished_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "help_requests_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      help_settings: {
        Row: {
          id: boolean;
          meet_url: string | null;
          stalled_days: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          id?: boolean;
          meet_url?: string | null;
          stalled_days?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          id?: boolean;
          meet_url?: string | null;
          stalled_days?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      invoice_number_counters: {
        Row: {
          artisan_id: string;
          created_at: string;
          last_number: number;
          updated_at: string;
          year: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          last_number: number;
          updated_at?: string;
          year: number;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          last_number?: number;
          updated_at?: string;
          year?: number;
        };
        Relationships: [
          {
            foreignKeyName: "invoice_number_counters_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      invoice_payments: {
        Row: {
          amount_cents: number;
          artisan_id: string;
          chantier_id: string;
          created_at: string;
          id: string;
          invoice_id: string;
          paid_at: string | null;
          status: Database["public"]["Enums"]["payment_status"];
          stripe_account_id: string;
          stripe_checkout_session_id: string | null;
          stripe_payment_intent_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          artisan_id: string;
          chantier_id: string;
          created_at?: string;
          id?: string;
          invoice_id: string;
          paid_at?: string | null;
          status?: Database["public"]["Enums"]["payment_status"];
          stripe_account_id: string;
          stripe_checkout_session_id?: string | null;
          stripe_payment_intent_id?: string | null;
          updated_at?: string;
        };
        Update: {
          amount_cents?: number;
          artisan_id?: string;
          chantier_id?: string;
          created_at?: string;
          id?: string;
          invoice_id?: string;
          paid_at?: string | null;
          status?: Database["public"]["Enums"]["payment_status"];
          stripe_account_id?: string;
          stripe_checkout_session_id?: string | null;
          stripe_payment_intent_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "invoice_payments_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoice_payments_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoice_payments_invoice_id_fkey";
            columns: ["invoice_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["id"];
          },
        ];
      };
      invoices: {
        Row: {
          amendment_id: string | null;
          artisan_id: string;
          chantier_id: string | null;
          client_id: string | null;
          created_at: string;
          credited_invoice_id: string | null;
          document: NonNullable<Json>;
          due_on: string | null;
          id: string;
          issued_by: string | null;
          issued_on: string;
          kind: Database["public"]["Enums"]["invoice_kind"];
          numero: string;
          operation_category: string;
          paid_on: string | null;
          payment_id: string | null;
          payment_method: string | null;
          payment_reference: string | null;
          pdf_path: string | null;
          quote_id: string | null;
          reason: string | null;
          refund_method: string | null;
          refund_status: string | null;
          refunded_on: string | null;
          retention_cents: number;
          stripe_refund_id: string | null;
          stripe_refunds: Json | null;
          total_ht_cents: number;
          total_ttc_cents: number;
          total_tva_cents: number;
          updated_at: string;
          vat_breakdown: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          amendment_id?: string | null;
          artisan_id: string;
          chantier_id?: string | null;
          client_id?: string | null;
          created_at?: string;
          credited_invoice_id?: string | null;
          document: NonNullable<Json>;
          due_on?: string | null;
          id?: string;
          issued_by?: string | null;
          issued_on: string;
          kind: Database["public"]["Enums"]["invoice_kind"];
          numero: string;
          operation_category?: string;
          paid_on?: string | null;
          payment_id?: string | null;
          payment_method?: string | null;
          payment_reference?: string | null;
          pdf_path?: string | null;
          quote_id?: string | null;
          reason?: string | null;
          refund_method?: string | null;
          refund_status?: string | null;
          refunded_on?: string | null;
          retention_cents?: number;
          stripe_refund_id?: string | null;
          stripe_refunds?: Json | null;
          total_ht_cents: number;
          total_ttc_cents: number;
          total_tva_cents: number;
          updated_at?: string;
          vat_breakdown: NonNullable<Json>;
        };
        Update: {
          amendment_id?: string | null;
          artisan_id?: string;
          chantier_id?: string | null;
          client_id?: string | null;
          created_at?: string;
          credited_invoice_id?: string | null;
          document?: NonNullable<Json>;
          due_on?: string | null;
          id?: string;
          issued_by?: string | null;
          issued_on?: string;
          kind?: Database["public"]["Enums"]["invoice_kind"];
          numero?: string;
          operation_category?: string;
          paid_on?: string | null;
          payment_id?: string | null;
          payment_method?: string | null;
          payment_reference?: string | null;
          pdf_path?: string | null;
          quote_id?: string | null;
          reason?: string | null;
          refund_method?: string | null;
          refund_status?: string | null;
          refunded_on?: string | null;
          retention_cents?: number;
          stripe_refund_id?: string | null;
          stripe_refunds?: Json | null;
          total_ht_cents?: number;
          total_ttc_cents?: number;
          total_tva_cents?: number;
          updated_at?: string;
          vat_breakdown?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "invoices_amendment_id_fkey";
            columns: ["amendment_id"];
            isOneToOne: false;
            referencedRelation: "quote_amendments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoices_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoices_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoices_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoices_credited_invoice_id_fkey";
            columns: ["credited_invoice_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoices_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: true;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoices_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
        ];
      };
      launch_alerts: {
        Row: {
          created_at: string;
          email: string | null;
          email_consent_at: string | null;
          first_name: string | null;
          id: string;
          notified_at: string | null;
          phone: string | null;
          phone_verified: boolean;
          platform: Database["public"]["Enums"]["push_platform"] | null;
          project_id: string | null;
          push_token: string | null;
          sending_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email?: string | null;
          email_consent_at?: string | null;
          first_name?: string | null;
          id?: string;
          notified_at?: string | null;
          phone?: string | null;
          phone_verified?: boolean;
          platform?: Database["public"]["Enums"]["push_platform"] | null;
          project_id?: string | null;
          push_token?: string | null;
          sending_at?: string | null;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          email_consent_at?: string | null;
          first_name?: string | null;
          id?: string;
          notified_at?: string | null;
          phone?: string | null;
          phone_verified?: boolean;
          platform?: Database["public"]["Enums"]["push_platform"] | null;
          project_id?: string | null;
          push_token?: string | null;
          sending_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "launch_alerts_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      launch_members: {
        Row: {
          active: boolean;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["launch_member_kind"];
          mission: string | null;
          nom: string;
          objectif_valides: number | null;
          ordre: number;
          ref: string | null;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["launch_member_kind"];
          mission?: string | null;
          nom: string;
          objectif_valides?: number | null;
          ordre?: number;
          ref?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["launch_member_kind"];
          mission?: string | null;
          nom?: string;
          objectif_valides?: number | null;
          ordre?: number;
          ref?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      launch_settings: {
        Row: {
          alerte_retard: boolean;
          classement_visible: boolean;
          debut_recrutement: string | null;
          email_lundi: boolean;
          email_lundi_envoye: string | null;
          fin_recrutement: string | null;
          id: boolean;
          objectif_valides: number | null;
          repere_visites_jour: number;
          rythme_demarrage: number;
          rythme_semaine: number;
          semaines_demarrage: number;
          seuil_couverture: number;
          seuil_fiche_complete: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          alerte_retard?: boolean;
          classement_visible?: boolean;
          debut_recrutement?: string | null;
          email_lundi?: boolean;
          email_lundi_envoye?: string | null;
          fin_recrutement?: string | null;
          id?: boolean;
          objectif_valides?: number | null;
          repere_visites_jour?: number;
          rythme_demarrage?: number;
          rythme_semaine?: number;
          semaines_demarrage?: number;
          seuil_couverture?: number;
          seuil_fiche_complete?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          alerte_retard?: boolean;
          classement_visible?: boolean;
          debut_recrutement?: string | null;
          email_lundi?: boolean;
          email_lundi_envoye?: string | null;
          fin_recrutement?: string | null;
          id?: boolean;
          objectif_valides?: number | null;
          repere_visites_jour?: number;
          rythme_demarrage?: number;
          rythme_semaine?: number;
          semaines_demarrage?: number;
          seuil_couverture?: number;
          seuil_fiche_complete?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      launch_targets: {
        Row: {
          created_at: string;
          id: string;
          indicateur: string;
          jour: string | null;
          member_id: string | null;
          updated_at: string;
          valeur: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          indicateur: string;
          jour?: string | null;
          member_id?: string | null;
          updated_at?: string;
          valeur: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          indicateur?: string;
          jour?: string | null;
          member_id?: string | null;
          updated_at?: string;
          valeur?: number;
        };
        Relationships: [
          {
            foreignKeyName: "launch_targets_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "launch_members";
            referencedColumns: ["id"];
          },
        ];
      };
      launch_tasks: {
        Row: {
          categorie: string;
          created_at: string;
          created_by: string | null;
          debut: string | null;
          detail: string | null;
          echeance: string | null;
          fait_le: string | null;
          fait_par: string | null;
          id: string;
          jalon: boolean;
          member_id: string | null;
          ordre: number;
          partage: boolean;
          phase: Database["public"]["Enums"]["launch_phase"];
          recurrence: string | null;
          ref: string | null;
          statut: Database["public"]["Enums"]["launch_task_status"];
          titre: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          categorie?: string;
          created_at?: string;
          created_by?: string | null;
          debut?: string | null;
          detail?: string | null;
          echeance?: string | null;
          fait_le?: string | null;
          fait_par?: string | null;
          id?: string;
          jalon?: boolean;
          member_id?: string | null;
          ordre?: number;
          partage?: boolean;
          phase?: Database["public"]["Enums"]["launch_phase"];
          recurrence?: string | null;
          ref?: string | null;
          statut?: Database["public"]["Enums"]["launch_task_status"];
          titre: string;
          updated_at?: string;
        };
        Update: {
          categorie?: string;
          created_at?: string;
          created_by?: string | null;
          debut?: string | null;
          detail?: string | null;
          echeance?: string | null;
          fait_le?: string | null;
          fait_par?: string | null;
          id?: string;
          jalon?: boolean;
          member_id?: string | null;
          ordre?: number;
          partage?: boolean;
          phase?: Database["public"]["Enums"]["launch_phase"];
          recurrence?: string | null;
          ref?: string | null;
          statut?: Database["public"]["Enums"]["launch_task_status"];
          titre?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "launch_tasks_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "launch_members";
            referencedColumns: ["id"];
          },
        ];
      };
      legal_acceptances: {
        Row: {
          accepted_at: string;
          created_at: string;
          document: Database["public"]["Enums"]["legal_document"];
          id: string;
          ip: unknown;
          updated_at: string;
          user_id: string;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string;
          created_at?: string;
          document: Database["public"]["Enums"]["legal_document"];
          id?: string;
          ip?: unknown;
          updated_at?: string;
          user_id: string;
          version: string;
        };
        Update: {
          accepted_at?: string;
          created_at?: string;
          document?: Database["public"]["Enums"]["legal_document"];
          id?: string;
          ip?: unknown;
          updated_at?: string;
          user_id?: string;
          version?: string;
        };
        Relationships: [];
      };
      library_invoice_reviews: {
        Row: {
          artisan_id: string;
          expense_line_id: string;
          reviewed_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          expense_line_id: string;
          reviewed_at?: string;
        };
        Update: {
          artisan_id?: string;
          expense_line_id?: string;
          reviewed_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "library_invoice_reviews_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "library_invoice_reviews_expense_line_id_fkey";
            columns: ["expense_line_id"];
            isOneToOne: true;
            referencedRelation: "expense_lines";
            referencedColumns: ["id"];
          },
        ];
      };
      library_price_raises: {
        Row: {
          artisan_id: string;
          created_at: string;
          id: string;
          on_supplies: boolean;
          on_works: boolean;
          previous: NonNullable<Json>;
          rate_bp: number;
          rounding: string;
          supplies_count: number;
          undone_at: string | null;
          works_count: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          id?: string;
          on_supplies: boolean;
          on_works: boolean;
          previous?: NonNullable<Json>;
          rate_bp: number;
          rounding: string;
          supplies_count?: number;
          undone_at?: string | null;
          works_count?: number;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          id?: string;
          on_supplies?: boolean;
          on_works?: boolean;
          previous?: NonNullable<Json>;
          rate_bp?: number;
          rounding?: string;
          supplies_count?: number;
          undone_at?: string | null;
          works_count?: number;
        };
        Relationships: [
          {
            foreignKeyName: "library_price_raises_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      menao_einvoice_account: {
        Row: {
          company_id: number | null;
          company_name: string | null;
          company_number: string | null;
          directory_identifier: string | null;
          event_cursor: number;
          id: boolean;
          invoice_cursor: number;
          last_error: string | null;
          last_sync_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          company_id?: number | null;
          company_name?: string | null;
          company_number?: string | null;
          directory_identifier?: string | null;
          event_cursor?: number;
          id?: boolean;
          invoice_cursor?: number;
          last_error?: string | null;
          last_sync_at?: string | null;
          updated_at?: string;
        };
        Update: {
          company_id?: number | null;
          company_name?: string | null;
          company_number?: string | null;
          directory_identifier?: string | null;
          event_cursor?: number;
          id?: boolean;
          invoice_cursor?: number;
          last_error?: string | null;
          last_sync_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      menao_invoices_in: {
        Row: {
          created_at: string;
          format: string;
          id: string;
          is_credit_note: boolean;
          issued_on: string;
          numero: string;
          original_mime: string;
          original_path: string;
          pdf_path: string;
          platform_invoice_id: string;
          refusal_note: string | null;
          refusal_reason: string | null;
          refused_at: string | null;
          status: string;
          status_attempts: number;
          status_error: string | null;
          status_sent_at: string | null;
          status_to_send: string | null;
          supplier_name: string;
          supplier_siren: string | null;
          total_ht_cents: number | null;
          total_ttc_cents: number;
          total_tva_cents: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          format: string;
          id?: string;
          is_credit_note?: boolean;
          issued_on: string;
          numero: string;
          original_mime: string;
          original_path: string;
          pdf_path: string;
          platform_invoice_id: string;
          refusal_note?: string | null;
          refusal_reason?: string | null;
          refused_at?: string | null;
          status?: string;
          status_attempts?: number;
          status_error?: string | null;
          status_sent_at?: string | null;
          status_to_send?: string | null;
          supplier_name: string;
          supplier_siren?: string | null;
          total_ht_cents?: number | null;
          total_ttc_cents: number;
          total_tva_cents?: number | null;
        };
        Update: {
          created_at?: string;
          format?: string;
          id?: string;
          is_credit_note?: boolean;
          issued_on?: string;
          numero?: string;
          original_mime?: string;
          original_path?: string;
          pdf_path?: string;
          platform_invoice_id?: string;
          refusal_note?: string | null;
          refusal_reason?: string | null;
          refused_at?: string | null;
          status?: string;
          status_attempts?: number;
          status_error?: string | null;
          status_sent_at?: string | null;
          status_to_send?: string | null;
          supplier_name?: string;
          supplier_siren?: string | null;
          total_ht_cents?: number | null;
          total_ttc_cents?: number;
          total_tva_cents?: number | null;
        };
        Relationships: [];
      };
      menao_invoices_out: {
        Row: {
          artisan_id: string | null;
          attempts: number;
          client_note: string | null;
          created_at: string;
          encaissee_sent_at: string | null;
          id: string;
          issued_on: string;
          kind: string;
          last_error: string | null;
          numero: string;
          paid_on: string | null;
          platform_invoice_id: number | null;
          reason_code: string | null;
          recipient: string | null;
          sent_at: string | null;
          snapshot: NonNullable<Json>;
          state: string;
          stripe_id: string;
          total_ht_cents: number;
          total_ttc_cents: number;
          total_tva_cents: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id?: string | null;
          attempts?: number;
          client_note?: string | null;
          created_at?: string;
          encaissee_sent_at?: string | null;
          id?: string;
          issued_on: string;
          kind: string;
          last_error?: string | null;
          numero: string;
          paid_on?: string | null;
          platform_invoice_id?: number | null;
          reason_code?: string | null;
          recipient?: string | null;
          sent_at?: string | null;
          snapshot: NonNullable<Json>;
          state?: string;
          stripe_id: string;
          total_ht_cents: number;
          total_ttc_cents: number;
          total_tva_cents: number;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string | null;
          attempts?: number;
          client_note?: string | null;
          created_at?: string;
          encaissee_sent_at?: string | null;
          id?: string;
          issued_on?: string;
          kind?: string;
          last_error?: string | null;
          numero?: string;
          paid_on?: string | null;
          platform_invoice_id?: number | null;
          reason_code?: string | null;
          recipient?: string | null;
          sent_at?: string | null;
          snapshot?: NonNullable<Json>;
          state?: string;
          stripe_id?: string;
          total_ht_cents?: number;
          total_ttc_cents?: number;
          total_tva_cents?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "menao_invoices_out_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      menao_supplies: {
        Row: {
          code: string;
          created_at: string;
          designation: string;
          id: string;
          price_max_cents: number | null;
          price_min_cents: number | null;
          price_on: string | null;
          price_source: string | null;
          trade_code: string | null;
          unit: Database["public"]["Enums"]["quote_unit"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          designation: string;
          id?: string;
          price_max_cents?: number | null;
          price_min_cents?: number | null;
          price_on?: string | null;
          price_source?: string | null;
          trade_code?: string | null;
          unit: Database["public"]["Enums"]["quote_unit"];
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          designation?: string;
          id?: string;
          price_max_cents?: number | null;
          price_min_cents?: number | null;
          price_on?: string | null;
          price_source?: string | null;
          trade_code?: string | null;
          unit?: Database["public"]["Enums"]["quote_unit"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "menao_supplies_trade_code_fkey";
            columns: ["trade_code"];
            isOneToOne: false;
            referencedRelation: "trades";
            referencedColumns: ["code"];
          },
        ];
      };
      menao_work_components: {
        Row: {
          position: number;
          quantity_milli: number;
          supply_id: string;
          work_id: string;
        };
        ComputedFields: never;
        Insert: {
          position: number;
          quantity_milli: number;
          supply_id: string;
          work_id: string;
        };
        Update: {
          position?: number;
          quantity_milli?: number;
          supply_id?: string;
          work_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "menao_work_components_supply_id_fkey";
            columns: ["supply_id"];
            isOneToOne: false;
            referencedRelation: "menao_supplies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "menao_work_components_work_id_fkey";
            columns: ["work_id"];
            isOneToOne: false;
            referencedRelation: "menao_works";
            referencedColumns: ["id"];
          },
        ];
      };
      menao_works: {
        Row: {
          active: boolean;
          code: string;
          created_at: string;
          description: string | null;
          designation: string;
          essential: boolean;
          family: string | null;
          hours_milli: number;
          id: string;
          keywords: string[];
          position: number;
          reference: string | null;
          trade_code: string | null;
          unit: Database["public"]["Enums"]["quote_unit"];
          updated_at: string;
          vat_rate_bp: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          code: string;
          created_at?: string;
          description?: string | null;
          designation: string;
          essential?: boolean;
          family?: string | null;
          hours_milli: number;
          id?: string;
          keywords?: string[];
          position: number;
          reference?: string | null;
          trade_code?: string | null;
          unit: Database["public"]["Enums"]["quote_unit"];
          updated_at?: string;
          vat_rate_bp?: number;
        };
        Update: {
          active?: boolean;
          code?: string;
          created_at?: string;
          description?: string | null;
          designation?: string;
          essential?: boolean;
          family?: string | null;
          hours_milli?: number;
          id?: string;
          keywords?: string[];
          position?: number;
          reference?: string | null;
          trade_code?: string | null;
          unit?: Database["public"]["Enums"]["quote_unit"];
          updated_at?: string;
          vat_rate_bp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "menao_works_trade_code_fkey";
            columns: ["trade_code"];
            isOneToOne: false;
            referencedRelation: "trades";
            referencedColumns: ["code"];
          },
        ];
      };
      message_pushes: {
        Row: {
          attempts: number;
          created_at: string;
          id: string;
          locked_at: string | null;
          message_id: string;
          pushed_at: string | null;
          status: Database["public"]["Enums"]["message_push_status"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          created_at?: string;
          id?: string;
          locked_at?: string | null;
          message_id: string;
          pushed_at?: string | null;
          status?: Database["public"]["Enums"]["message_push_status"];
          user_id: string;
        };
        Update: {
          attempts?: number;
          created_at?: string;
          id?: string;
          locked_at?: string | null;
          message_id?: string;
          pushed_at?: string | null;
          status?: Database["public"]["Enums"]["message_push_status"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "message_pushes_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: true;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
        ];
      };
      message_reads: {
        Row: {
          chantier_id: string;
          read_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          chantier_id: string;
          read_at?: string;
          user_id: string;
        };
        Update: {
          chantier_id?: string;
          read_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "message_reads_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      message_templates: {
        Row: {
          artisan_id: string;
          templates: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          templates?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          templates?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "message_templates_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          author_id: string | null;
          body: string | null;
          chantier_id: string;
          chosen_slot: string | null;
          created_at: string;
          duration_seconds: number | null;
          hidden_at: string | null;
          id: string;
          kind: Database["public"]["Enums"]["message_kind"];
          moderated_by: string | null;
          moderation_reason: string | null;
          read_at: string | null;
          slots: string[] | null;
          storage_path: string | null;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          body?: string | null;
          chantier_id: string;
          chosen_slot?: string | null;
          created_at?: string;
          duration_seconds?: number | null;
          hidden_at?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["message_kind"];
          moderated_by?: string | null;
          moderation_reason?: string | null;
          read_at?: string | null;
          slots?: string[] | null;
          storage_path?: string | null;
        };
        Update: {
          author_id?: string | null;
          body?: string | null;
          chantier_id?: string;
          chosen_slot?: string | null;
          created_at?: string;
          duration_seconds?: number | null;
          hidden_at?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["message_kind"];
          moderated_by?: string | null;
          moderation_reason?: string | null;
          read_at?: string | null;
          slots?: string[] | null;
          storage_path?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "messages_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          attempts: number;
          candidate_id: string | null;
          channel: Database["public"]["Enums"]["notification_channel"];
          client_id: string | null;
          created_at: string;
          data: NonNullable<Json>;
          id: string;
          last_error: string | null;
          locked_at: string | null;
          push_attempts: number;
          push_locked_at: string | null;
          push_status: Database["public"]["Enums"]["notification_status"] | null;
          pushed_at: string | null;
          read_at: string | null;
          send_after: string;
          sent_at: string | null;
          status: Database["public"]["Enums"]["notification_status"];
          ticket_id: string | null;
          type: Database["public"]["Enums"]["notification_type"];
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          candidate_id?: string | null;
          channel?: Database["public"]["Enums"]["notification_channel"];
          client_id?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          id?: string;
          last_error?: string | null;
          locked_at?: string | null;
          push_attempts?: number;
          push_locked_at?: string | null;
          push_status?: Database["public"]["Enums"]["notification_status"] | null;
          pushed_at?: string | null;
          read_at?: string | null;
          send_after?: string;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["notification_status"];
          ticket_id?: string | null;
          type: Database["public"]["Enums"]["notification_type"];
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          attempts?: number;
          candidate_id?: string | null;
          channel?: Database["public"]["Enums"]["notification_channel"];
          client_id?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          id?: string;
          last_error?: string | null;
          locked_at?: string | null;
          push_attempts?: number;
          push_locked_at?: string | null;
          push_status?: Database["public"]["Enums"]["notification_status"] | null;
          pushed_at?: string | null;
          read_at?: string | null;
          send_after?: string;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["notification_status"];
          ticket_id?: string | null;
          type?: Database["public"]["Enums"]["notification_type"];
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_candidate_id_fkey";
            columns: ["candidate_id"];
            isOneToOne: false;
            referencedRelation: "commercial_candidates";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      partner_attributions: {
        Row: {
          artisan_id: string | null;
          created_at: string;
          id: string;
          partner_id: string;
          project_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id?: string | null;
          created_at?: string;
          id?: string;
          partner_id: string;
          project_id?: string | null;
        };
        Update: {
          artisan_id?: string | null;
          created_at?: string;
          id?: string;
          partner_id?: string;
          project_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "partner_attributions_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "partner_attributions_partner_id_fkey";
            columns: ["partner_id"];
            isOneToOne: false;
            referencedRelation: "partners";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "partner_attributions_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: true;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      partner_commissions: {
        Row: {
          amount_cents: number;
          artisan_id: string | null;
          cancel_reason: string | null;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["partner_commission_kind"];
          paid_at: string | null;
          partner_id: string;
          payout_reference: string | null;
          project_id: string | null;
          review_reason: string | null;
          status: Database["public"]["Enums"]["partner_commission_status"];
          updated_at: string;
          validate_after: string;
          validated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          artisan_id?: string | null;
          cancel_reason?: string | null;
          created_at?: string;
          id?: string;
          kind: Database["public"]["Enums"]["partner_commission_kind"];
          paid_at?: string | null;
          partner_id: string;
          payout_reference?: string | null;
          project_id?: string | null;
          review_reason?: string | null;
          status?: Database["public"]["Enums"]["partner_commission_status"];
          updated_at?: string;
          validate_after: string;
          validated_at?: string | null;
        };
        Update: {
          amount_cents?: number;
          artisan_id?: string | null;
          cancel_reason?: string | null;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["partner_commission_kind"];
          paid_at?: string | null;
          partner_id?: string;
          payout_reference?: string | null;
          project_id?: string | null;
          review_reason?: string | null;
          status?: Database["public"]["Enums"]["partner_commission_status"];
          updated_at?: string;
          validate_after?: string;
          validated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "partner_commissions_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "partner_commissions_partner_id_fkey";
            columns: ["partner_id"];
            isOneToOne: false;
            referencedRelation: "partners";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "partner_commissions_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      partner_recommendations: {
        Row: {
          created_at: string;
          from_artisan_id: string;
          id: string;
          project_id: string;
          request_id: string;
          status: string;
          to_artisan_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          from_artisan_id: string;
          id?: string;
          project_id: string;
          request_id: string;
          status?: string;
          to_artisan_id: string;
        };
        Update: {
          created_at?: string;
          from_artisan_id?: string;
          id?: string;
          project_id?: string;
          request_id?: string;
          status?: string;
          to_artisan_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "partner_recommendations_from_artisan_id_fkey";
            columns: ["from_artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "partner_recommendations_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "partner_recommendations_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "partner_recommendations_to_artisan_id_fkey";
            columns: ["to_artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      partner_settings: {
        Row: {
          delai_validation_jours: number;
          id: boolean;
          montant_abonne_centimes: number | null;
          montant_demande_centimes: number | null;
          plafond_demandes_mois: number | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          delai_validation_jours?: number;
          id?: boolean;
          montant_abonne_centimes?: number | null;
          montant_demande_centimes?: number | null;
          plafond_demandes_mois?: number | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          delai_validation_jours?: number;
          id?: boolean;
          montant_abonne_centimes?: number | null;
          montant_demande_centimes?: number | null;
          plafond_demandes_mois?: number | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      partners: {
        Row: {
          code: string;
          contact_email: string;
          contact_phone: string | null;
          created_at: string;
          created_by: string | null;
          dashboard_token: string | null;
          id: string;
          montant_abonne_centimes: number | null;
          montant_demande_centimes: number | null;
          nom: string;
          notes: string | null;
          page_message: string | null;
          page_publique: boolean;
          plafond_demandes_mois: number | null;
          siret: string;
          status: Database["public"]["Enums"]["partner_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          contact_email: string;
          contact_phone?: string | null;
          created_at?: string;
          created_by?: string | null;
          dashboard_token?: string | null;
          id?: string;
          montant_abonne_centimes?: number | null;
          montant_demande_centimes?: number | null;
          nom: string;
          notes?: string | null;
          page_message?: string | null;
          page_publique?: boolean;
          plafond_demandes_mois?: number | null;
          siret: string;
          status?: Database["public"]["Enums"]["partner_status"];
          updated_at?: string;
        };
        Update: {
          code?: string;
          contact_email?: string;
          contact_phone?: string | null;
          created_at?: string;
          created_by?: string | null;
          dashboard_token?: string | null;
          id?: string;
          montant_abonne_centimes?: number | null;
          montant_demande_centimes?: number | null;
          nom?: string;
          notes?: string | null;
          page_message?: string | null;
          page_publique?: boolean;
          plafond_demandes_mois?: number | null;
          siret?: string;
          status?: Database["public"]["Enums"]["partner_status"];
          updated_at?: string;
        };
        Relationships: [];
      };
      payment_reminder_settings: {
        Row: {
          artisan_id: string;
          auto: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          auto?: boolean;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          auto?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payment_reminder_settings_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_reminders: {
        Row: {
          artisan_id: string;
          chantier_id: string;
          id: string;
          kind: Database["public"]["Enums"]["payment_kind"];
          mode: string;
          sent_at: string;
          step: number | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          chantier_id: string;
          id?: string;
          kind: Database["public"]["Enums"]["payment_kind"];
          mode: string;
          sent_at?: string;
          step?: number | null;
        };
        Update: {
          artisan_id?: string;
          chantier_id?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["payment_kind"];
          mode?: string;
          sent_at?: string;
          step?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "payment_reminders_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_reminders_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: {
          amendment_id: string | null;
          amount_cents: number;
          artisan_id: string;
          chantier_id: string;
          created_at: string;
          currency: string;
          id: string;
          import_id: string | null;
          kind: Database["public"]["Enums"]["payment_kind"];
          method: string;
          paid_at: string | null;
          quote_id: string;
          recorded_by: string | null;
          reference: string | null;
          status: Database["public"]["Enums"]["payment_status"];
          stripe_account_id: string | null;
          stripe_checkout_session_id: string | null;
          stripe_payment_intent_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amendment_id?: string | null;
          amount_cents: number;
          artisan_id: string;
          chantier_id: string;
          created_at?: string;
          currency?: string;
          id?: string;
          import_id?: string | null;
          kind: Database["public"]["Enums"]["payment_kind"];
          method?: string;
          paid_at?: string | null;
          quote_id: string;
          recorded_by?: string | null;
          reference?: string | null;
          status?: Database["public"]["Enums"]["payment_status"];
          stripe_account_id?: string | null;
          stripe_checkout_session_id?: string | null;
          stripe_payment_intent_id?: string | null;
          updated_at?: string;
        };
        Update: {
          amendment_id?: string | null;
          amount_cents?: number;
          artisan_id?: string;
          chantier_id?: string;
          created_at?: string;
          currency?: string;
          id?: string;
          import_id?: string | null;
          kind?: Database["public"]["Enums"]["payment_kind"];
          method?: string;
          paid_at?: string | null;
          quote_id?: string;
          recorded_by?: string | null;
          reference?: string | null;
          status?: Database["public"]["Enums"]["payment_status"];
          stripe_account_id?: string | null;
          stripe_checkout_session_id?: string | null;
          stripe_payment_intent_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payments_amendment_id_fkey";
            columns: ["amendment_id"];
            isOneToOne: false;
            referencedRelation: "quote_amendments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_import_id_fkey";
            columns: ["import_id"];
            isOneToOne: false;
            referencedRelation: "data_imports";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
        ];
      };
      phone_verifications: {
        Row: {
          attempts: number;
          code_hash: string;
          created_at: string;
          expires_at: string;
          id: string;
          phone: string;
          user_id: string;
          verified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          code_hash: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          phone: string;
          user_id: string;
          verified_at?: string | null;
        };
        Update: {
          attempts?: number;
          code_hash?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          phone?: string;
          user_id?: string;
          verified_at?: string | null;
        };
        Relationships: [];
      };
      plan_features: {
        Row: {
          categorie: string;
          created_at: string;
          detail: string | null;
          id: string;
          libelle: string;
          ordre: number;
          updated_at: string;
          valeurs: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          categorie: string;
          created_at?: string;
          detail?: string | null;
          id?: string;
          libelle: string;
          ordre?: number;
          updated_at?: string;
          valeurs?: NonNullable<Json>;
        };
        Update: {
          categorie?: string;
          created_at?: string;
          detail?: string | null;
          id?: string;
          libelle?: string;
          ordre?: number;
          updated_at?: string;
          valeurs?: NonNullable<Json>;
        };
        Relationships: [];
      };
      plans: {
        Row: {
          accroche: string | null;
          avantages: NonNullable<Json>;
          code: string;
          created_at: string;
          id: string;
          limites: NonNullable<Json>;
          nom: string;
          ordre: number;
          ouverte: boolean;
          points: NonNullable<Json>;
          prix_mensuel_ht_centimes: number;
          prix_reference_ht_centimes: number | null;
          recommandee: boolean;
          stripe_lookup_key: string;
          stripe_lookup_key_annuel: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          accroche?: string | null;
          avantages?: NonNullable<Json>;
          code: string;
          created_at?: string;
          id?: string;
          limites?: NonNullable<Json>;
          nom: string;
          ordre?: number;
          ouverte?: boolean;
          points?: NonNullable<Json>;
          prix_mensuel_ht_centimes: number;
          prix_reference_ht_centimes?: number | null;
          recommandee?: boolean;
          stripe_lookup_key: string;
          stripe_lookup_key_annuel: string;
          updated_at?: string;
        };
        Update: {
          accroche?: string | null;
          avantages?: NonNullable<Json>;
          code?: string;
          created_at?: string;
          id?: string;
          limites?: NonNullable<Json>;
          nom?: string;
          ordre?: number;
          ouverte?: boolean;
          points?: NonNullable<Json>;
          prix_mensuel_ht_centimes?: number;
          prix_reference_ht_centimes?: number | null;
          recommandee?: boolean;
          stripe_lookup_key?: string;
          stripe_lookup_key_annuel?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      platform_settings: {
        Row: {
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value: NonNullable<Json>;
        };
        Update: {
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: NonNullable<Json>;
        };
        Relationships: [];
      };
      prepared_signups: {
        Row: {
          commercial_id: string;
          company_name: string | null;
          consent_at: string;
          converted_at: string | null;
          created_at: string;
          draft: Json | null;
          email: string | null;
          expires_at: string;
          first_name: string | null;
          id: string;
          key: string;
          last_name: string | null;
          opened_at: string | null;
          phone: string | null;
          siret: string;
        };
        ComputedFields: never;
        Insert: {
          commercial_id: string;
          company_name?: string | null;
          consent_at?: string;
          converted_at?: string | null;
          created_at?: string;
          draft?: Json | null;
          email?: string | null;
          expires_at?: string;
          first_name?: string | null;
          id?: string;
          key?: string;
          last_name?: string | null;
          opened_at?: string | null;
          phone?: string | null;
          siret: string;
        };
        Update: {
          commercial_id?: string;
          company_name?: string | null;
          consent_at?: string;
          converted_at?: string | null;
          created_at?: string;
          draft?: Json | null;
          email?: string | null;
          expires_at?: string;
          first_name?: string | null;
          id?: string;
          key?: string;
          last_name?: string | null;
          opened_at?: string | null;
          phone?: string | null;
          siret?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prepared_signups_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          created_at: string;
          first_name: string | null;
          id: string;
          last_name: string | null;
          marketing_opt_in: boolean;
          marketing_updated_at: string | null;
          notification_preferences: NonNullable<Json>;
          phone: string | null;
          role: Database["public"]["Enums"]["app_role"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          created_at?: string;
          first_name?: string | null;
          id?: string;
          last_name?: string | null;
          marketing_opt_in?: boolean;
          marketing_updated_at?: string | null;
          notification_preferences?: NonNullable<Json>;
          phone?: string | null;
          role?: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          avatar_path?: string | null;
          created_at?: string;
          first_name?: string | null;
          id?: string;
          last_name?: string | null;
          marketing_opt_in?: boolean;
          marketing_updated_at?: string | null;
          notification_preferences?: NonNullable<Json>;
          phone?: string | null;
          role?: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      project_photos: {
        Row: {
          created_at: string;
          id: string;
          project_id: string;
          sort_order: number;
          storage_path: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          project_id: string;
          sort_order?: number;
          storage_path: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          project_id?: string;
          sort_order?: number;
          storage_path?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_photos_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      project_transfers: {
        Row: {
          created_at: string;
          expires_at: string;
          from_user_id: string;
          id: string;
          project_id: string;
          token_hash: string;
          used_at: string | null;
          via_ouverture: boolean;
          via_telephone: boolean;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at?: string;
          from_user_id: string;
          id?: string;
          project_id: string;
          token_hash: string;
          used_at?: string | null;
          via_ouverture?: boolean;
          via_telephone?: boolean;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          from_user_id?: string;
          id?: string;
          project_id?: string;
          token_hash?: string;
          used_at?: string | null;
          via_ouverture?: boolean;
          via_telephone?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "project_transfers_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      projects: {
        Row: {
          adresse: string | null;
          ai_analysis: Json | null;
          ai_confidence: number | null;
          ai_model: string | null;
          analyzed_at: string | null;
          artisan_brief: string | null;
          budget: Database["public"]["Enums"]["project_budget"] | null;
          code_postal: string | null;
          created_at: string;
          criteria_validated_at: string | null;
          date_mode: Database["public"]["Enums"]["project_date_mode"];
          date_souhaitee: string | null;
          description: string;
          id: string;
          lieu_type: Database["public"]["Enums"]["project_lieu_type"] | null;
          location: unknown;
          logement: Json | null;
          logement_id: string | null;
          lot_dates: NonNullable<Json>;
          lot_trades: string[];
          parent_project_id: string | null;
          preferred_artisan_id: string | null;
          room_codes: string[];
          size_basis: string | null;
          size_class: string | null;
          size_confidence: string | null;
          size_estimated_at: string | null;
          size_max_cents: number | null;
          size_min_cents: number | null;
          size_prestations: Json | null;
          size_variants: Json | null;
          status: Database["public"]["Enums"]["project_status"];
          suggested_lots: NonNullable<Json>;
          summary: string | null;
          surface: Database["public"]["Enums"]["project_surface"] | null;
          trade_code: string | null;
          updated_at: string;
          urgence: boolean;
          urgence_manuelle: boolean | null;
          user_id: string;
          ville_code_insee: string | null;
          ville_location: unknown;
          ville_nom: string | null;
          work_type_codes: string[];
        };
        ComputedFields: never;
        Insert: {
          adresse?: string | null;
          ai_analysis?: Json | null;
          ai_confidence?: number | null;
          ai_model?: string | null;
          analyzed_at?: string | null;
          artisan_brief?: string | null;
          budget?: Database["public"]["Enums"]["project_budget"] | null;
          code_postal?: string | null;
          created_at?: string;
          criteria_validated_at?: string | null;
          date_mode?: Database["public"]["Enums"]["project_date_mode"];
          date_souhaitee?: string | null;
          description: string;
          id?: string;
          lieu_type?: Database["public"]["Enums"]["project_lieu_type"] | null;
          location?: unknown;
          logement?: Json | null;
          logement_id?: string | null;
          lot_dates?: NonNullable<Json>;
          lot_trades?: string[];
          parent_project_id?: string | null;
          preferred_artisan_id?: string | null;
          room_codes?: string[];
          size_basis?: string | null;
          size_class?: string | null;
          size_confidence?: string | null;
          size_estimated_at?: string | null;
          size_max_cents?: number | null;
          size_min_cents?: number | null;
          size_prestations?: Json | null;
          size_variants?: Json | null;
          status?: Database["public"]["Enums"]["project_status"];
          suggested_lots?: NonNullable<Json>;
          summary?: string | null;
          surface?: Database["public"]["Enums"]["project_surface"] | null;
          trade_code?: string | null;
          updated_at?: string;
          urgence?: boolean;
          urgence_manuelle?: boolean | null;
          user_id: string;
          ville_code_insee?: string | null;
          ville_location?: unknown;
          ville_nom?: string | null;
          work_type_codes?: string[];
        };
        Update: {
          adresse?: string | null;
          ai_analysis?: Json | null;
          ai_confidence?: number | null;
          ai_model?: string | null;
          analyzed_at?: string | null;
          artisan_brief?: string | null;
          budget?: Database["public"]["Enums"]["project_budget"] | null;
          code_postal?: string | null;
          created_at?: string;
          criteria_validated_at?: string | null;
          date_mode?: Database["public"]["Enums"]["project_date_mode"];
          date_souhaitee?: string | null;
          description?: string;
          id?: string;
          lieu_type?: Database["public"]["Enums"]["project_lieu_type"] | null;
          location?: unknown;
          logement?: Json | null;
          logement_id?: string | null;
          lot_dates?: NonNullable<Json>;
          lot_trades?: string[];
          parent_project_id?: string | null;
          preferred_artisan_id?: string | null;
          room_codes?: string[];
          size_basis?: string | null;
          size_class?: string | null;
          size_confidence?: string | null;
          size_estimated_at?: string | null;
          size_max_cents?: number | null;
          size_min_cents?: number | null;
          size_prestations?: Json | null;
          size_variants?: Json | null;
          status?: Database["public"]["Enums"]["project_status"];
          suggested_lots?: NonNullable<Json>;
          summary?: string | null;
          surface?: Database["public"]["Enums"]["project_surface"] | null;
          trade_code?: string | null;
          updated_at?: string;
          urgence?: boolean;
          urgence_manuelle?: boolean | null;
          user_id?: string;
          ville_code_insee?: string | null;
          ville_location?: unknown;
          ville_nom?: string | null;
          work_type_codes?: string[];
        };
        Relationships: [
          {
            foreignKeyName: "projects_logement_id_fkey";
            columns: ["logement_id"];
            isOneToOne: false;
            referencedRelation: "client_logements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "projects_parent_project_id_fkey";
            columns: ["parent_project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "projects_preferred_artisan_id_fkey";
            columns: ["preferred_artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "projects_trade_code_fkey";
            columns: ["trade_code"];
            isOneToOne: false;
            referencedRelation: "trades";
            referencedColumns: ["code"];
          },
        ];
      };
      prospect_briefs: {
        Row: {
          content: NonNullable<Json>;
          created_at: string;
          prospect_id: string;
        };
        ComputedFields: never;
        Insert: {
          content: NonNullable<Json>;
          created_at?: string;
          prospect_id: string;
        };
        Update: {
          content?: NonNullable<Json>;
          created_at?: string;
          prospect_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prospect_briefs_prospect_id_fkey";
            columns: ["prospect_id"];
            isOneToOne: true;
            referencedRelation: "prospect_follows";
            referencedColumns: ["prospect_id"];
          },
        ];
      };
      prospect_follows: {
        Row: {
          commercial_id: string;
          created_at: string;
          next_action_at: string | null;
          notes: string | null;
          phone: string | null;
          phone_source: string | null;
          prospect_id: string;
          status: Database["public"]["Enums"]["prospect_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          commercial_id: string;
          created_at?: string;
          next_action_at?: string | null;
          notes?: string | null;
          phone?: string | null;
          phone_source?: string | null;
          prospect_id: string;
          status?: Database["public"]["Enums"]["prospect_status"];
          updated_at?: string;
        };
        Update: {
          commercial_id?: string;
          created_at?: string;
          next_action_at?: string | null;
          notes?: string | null;
          phone?: string | null;
          phone_source?: string | null;
          prospect_id?: string;
          status?: Database["public"]["Enums"]["prospect_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prospect_follows_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "prospect_follows_prospect_id_fkey";
            columns: ["prospect_id"];
            isOneToOne: true;
            referencedRelation: "prospects";
            referencedColumns: ["id"];
          },
        ];
      };
      prospect_opt_outs: {
        Row: {
          created_at: string;
          siren: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          siren: string;
        };
        Update: {
          created_at?: string;
          siren?: string;
        };
        Relationships: [];
      };
      prospect_reports: {
        Row: {
          commercial_id: string;
          created_at: string;
          id: string;
          interest: string;
          next_action_label: string | null;
          objections: string[];
          prospect_id: string;
          summary: string;
        };
        ComputedFields: never;
        Insert: {
          commercial_id: string;
          created_at?: string;
          id?: string;
          interest: string;
          next_action_label?: string | null;
          objections?: string[];
          prospect_id: string;
          summary: string;
        };
        Update: {
          commercial_id?: string;
          created_at?: string;
          id?: string;
          interest?: string;
          next_action_label?: string | null;
          objections?: string[];
          prospect_id?: string;
          summary?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prospect_reports_commercial_id_fkey";
            columns: ["commercial_id"];
            isOneToOne: false;
            referencedRelation: "commercials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "prospect_reports_prospect_id_fkey";
            columns: ["prospect_id"];
            isOneToOne: false;
            referencedRelation: "prospect_follows";
            referencedColumns: ["prospect_id"];
          },
        ];
      };
      prospects: {
        Row: {
          adresse: string | null;
          ape_code: string | null;
          code_insee: string | null;
          code_postal: string | null;
          commune: string | null;
          created_at: string;
          date_creation: string | null;
          denomination: string;
          departement: string;
          enseigne: string | null;
          est_siege: boolean;
          id: string;
          location: unknown;
          nature_juridique: string | null;
          rge: boolean;
          seen_at: string;
          siren: string | null;
          siret: string;
          tranche_effectif: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          adresse?: string | null;
          ape_code?: string | null;
          code_insee?: string | null;
          code_postal?: string | null;
          commune?: string | null;
          created_at?: string;
          date_creation?: string | null;
          denomination: string;
          departement: string;
          enseigne?: string | null;
          est_siege?: boolean;
          id?: string;
          location?: unknown;
          nature_juridique?: string | null;
          rge?: boolean;
          seen_at?: string;
          siren?: never;
          siret: string;
          tranche_effectif?: string | null;
          updated_at?: string;
        };
        Update: {
          adresse?: string | null;
          ape_code?: string | null;
          code_insee?: string | null;
          code_postal?: string | null;
          commune?: string | null;
          created_at?: string;
          date_creation?: string | null;
          denomination?: string;
          departement?: string;
          enseigne?: string | null;
          est_siege?: boolean;
          id?: string;
          location?: unknown;
          nature_juridique?: string | null;
          rge?: boolean;
          seen_at?: string;
          siren?: never;
          siret?: string;
          tranche_effectif?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      push_tokens: {
        Row: {
          created_at: string;
          id: string;
          last_seen_at: string;
          platform: Database["public"]["Enums"]["push_platform"];
          token: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          last_seen_at?: string;
          platform: Database["public"]["Enums"]["push_platform"];
          token: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          last_seen_at?: string;
          platform?: Database["public"]["Enums"]["push_platform"];
          token?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      quote_amendment_lines: {
        Row: {
          amendment_id: string;
          created_at: string;
          description: string | null;
          designation: string;
          direction: Database["public"]["Enums"]["amendment_direction"];
          id: string;
          position: number;
          quantity_milli: number;
          quote_line_id: string | null;
          total_ht_cents: number;
          type: Database["public"]["Enums"]["quote_line_type"];
          unit: Database["public"]["Enums"]["quote_unit"];
          unit_price_ht_cents: number;
          vat_rate_bp: number;
        };
        ComputedFields: never;
        Insert: {
          amendment_id: string;
          created_at?: string;
          description?: string | null;
          designation: string;
          direction: Database["public"]["Enums"]["amendment_direction"];
          id?: string;
          position: number;
          quantity_milli: number;
          quote_line_id?: string | null;
          total_ht_cents: number;
          type: Database["public"]["Enums"]["quote_line_type"];
          unit: Database["public"]["Enums"]["quote_unit"];
          unit_price_ht_cents: number;
          vat_rate_bp: number;
        };
        Update: {
          amendment_id?: string;
          created_at?: string;
          description?: string | null;
          designation?: string;
          direction?: Database["public"]["Enums"]["amendment_direction"];
          id?: string;
          position?: number;
          quantity_milli?: number;
          quote_line_id?: string | null;
          total_ht_cents?: number;
          type?: Database["public"]["Enums"]["quote_line_type"];
          unit?: Database["public"]["Enums"]["quote_unit"];
          unit_price_ht_cents?: number;
          vat_rate_bp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "quote_amendment_lines_amendment_id_fkey";
            columns: ["amendment_id"];
            isOneToOne: false;
            referencedRelation: "quote_amendments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quote_amendment_lines_quote_line_id_fkey";
            columns: ["quote_line_id"];
            isOneToOne: false;
            referencedRelation: "quote_lines";
            referencedColumns: ["id"];
          },
        ];
      };
      quote_amendments: {
        Row: {
          artisan_id: string;
          cancelled_at: string | null;
          chantier_id: string;
          created_at: string;
          created_by: string | null;
          deposit_percent: number | null;
          document: Json | null;
          extra_days: number;
          id: string;
          moins_ht_cents: number;
          number: number | null;
          payment_mode: Database["public"]["Enums"]["amendment_payment_mode"];
          plus_ht_cents: number;
          quote_id: string;
          refused_at: string | null;
          sent_at: string | null;
          signature_proof_path: string | null;
          signed_at: string | null;
          signed_pdf_path: string | null;
          status: Database["public"]["Enums"]["amendment_status"];
          total_ht_cents: number;
          total_ttc_cents: number;
          total_tva_cents: number;
          transcript: string | null;
          transcript_language: string | null;
          updated_at: string;
          vat_breakdown: NonNullable<Json>;
          verified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          cancelled_at?: string | null;
          chantier_id: string;
          created_at?: string;
          created_by?: string | null;
          deposit_percent?: number | null;
          document?: Json | null;
          extra_days?: number;
          id?: string;
          moins_ht_cents?: number;
          number?: number | null;
          payment_mode?: Database["public"]["Enums"]["amendment_payment_mode"];
          plus_ht_cents?: number;
          quote_id: string;
          refused_at?: string | null;
          sent_at?: string | null;
          signature_proof_path?: string | null;
          signed_at?: string | null;
          signed_pdf_path?: string | null;
          status?: Database["public"]["Enums"]["amendment_status"];
          total_ht_cents?: number;
          total_ttc_cents?: number;
          total_tva_cents?: number;
          transcript?: string | null;
          transcript_language?: string | null;
          updated_at?: string;
          vat_breakdown?: NonNullable<Json>;
          verified_at?: string | null;
        };
        Update: {
          artisan_id?: string;
          cancelled_at?: string | null;
          chantier_id?: string;
          created_at?: string;
          created_by?: string | null;
          deposit_percent?: number | null;
          document?: Json | null;
          extra_days?: number;
          id?: string;
          moins_ht_cents?: number;
          number?: number | null;
          payment_mode?: Database["public"]["Enums"]["amendment_payment_mode"];
          plus_ht_cents?: number;
          quote_id?: string;
          refused_at?: string | null;
          sent_at?: string | null;
          signature_proof_path?: string | null;
          signed_at?: string | null;
          signed_pdf_path?: string | null;
          status?: Database["public"]["Enums"]["amendment_status"];
          total_ht_cents?: number;
          total_ttc_cents?: number;
          total_tva_cents?: number;
          transcript?: string | null;
          transcript_language?: string | null;
          updated_at?: string;
          vat_breakdown?: NonNullable<Json>;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "quote_amendments_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quote_amendments_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quote_amendments_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
        ];
      };
      quote_auto_drafts: {
        Row: {
          artisan_id: string;
          attempts: number;
          checks: NonNullable<Json>;
          created_at: string;
          duration_ms: number | null;
          failure: string | null;
          lines: Json | null;
          locked_at: string | null;
          photos: number;
          ready_at: string | null;
          request_id: string;
          runs: number;
          settled_at: string | null;
          status: Database["public"]["Enums"]["quote_auto_draft_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          attempts?: number;
          checks?: NonNullable<Json>;
          created_at?: string;
          duration_ms?: number | null;
          failure?: string | null;
          lines?: Json | null;
          locked_at?: string | null;
          photos?: number;
          ready_at?: string | null;
          request_id: string;
          runs?: number;
          settled_at?: string | null;
          status?: Database["public"]["Enums"]["quote_auto_draft_status"];
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          attempts?: number;
          checks?: NonNullable<Json>;
          created_at?: string;
          duration_ms?: number | null;
          failure?: string | null;
          lines?: Json | null;
          locked_at?: string | null;
          photos?: number;
          ready_at?: string | null;
          request_id?: string;
          runs?: number;
          settled_at?: string | null;
          status?: Database["public"]["Enums"]["quote_auto_draft_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quote_auto_drafts_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quote_auto_drafts_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: true;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      quote_dictations: {
        Row: {
          artisan_id: string;
          chantier_id: string;
          created_at: string;
          id: string;
          transcript: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          chantier_id: string;
          created_at?: string;
          id?: string;
          transcript: string;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          chantier_id?: string;
          created_at?: string;
          id?: string;
          transcript?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quote_dictations_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quote_dictations_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: true;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      quote_line_costs: {
        Row: {
          origin: Json | null;
          position: number;
          quote_id: string;
          unit_cost_cents: number | null;
          work_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          origin?: Json | null;
          position: number;
          quote_id: string;
          unit_cost_cents?: number | null;
          work_id?: string | null;
        };
        Update: {
          origin?: Json | null;
          position?: number;
          quote_id?: string;
          unit_cost_cents?: number | null;
          work_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "quote_line_costs_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quote_line_costs_work_id_fkey";
            columns: ["work_id"];
            isOneToOne: false;
            referencedRelation: "artisan_works";
            referencedColumns: ["id"];
          },
        ];
      };
      quote_lines: {
        Row: {
          created_at: string;
          description: string | null;
          designation: string;
          id: string;
          is_option: boolean;
          position: number;
          quantity_milli: number;
          quote_id: string;
          section: string | null;
          total_ht_cents: number;
          type: Database["public"]["Enums"]["quote_line_type"];
          unit: Database["public"]["Enums"]["quote_unit"];
          unit_label: string | null;
          unit_price_ht_cents: number;
          updated_at: string;
          vat_rate_bp: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          designation: string;
          id?: string;
          is_option?: boolean;
          position: number;
          quantity_milli: number;
          quote_id: string;
          section?: string | null;
          total_ht_cents: number;
          type: Database["public"]["Enums"]["quote_line_type"];
          unit: Database["public"]["Enums"]["quote_unit"];
          unit_label?: string | null;
          unit_price_ht_cents: number;
          updated_at?: string;
          vat_rate_bp: number;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          designation?: string;
          id?: string;
          is_option?: boolean;
          position?: number;
          quantity_milli?: number;
          quote_id?: string;
          section?: string | null;
          total_ht_cents?: number;
          type?: Database["public"]["Enums"]["quote_line_type"];
          unit?: Database["public"]["Enums"]["quote_unit"];
          unit_label?: string | null;
          unit_price_ht_cents?: number;
          updated_at?: string;
          vat_rate_bp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "quote_lines_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
        ];
      };
      quote_links: {
        Row: {
          artisan_id: string;
          channel: string;
          created_at: string;
          id: string;
          last_opened_at: string | null;
          open_count: number;
          opened_at: string | null;
          quote_id: string;
          revoked_at: string | null;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          channel: string;
          created_at?: string;
          id?: string;
          last_opened_at?: string | null;
          open_count?: number;
          opened_at?: string | null;
          quote_id: string;
          revoked_at?: string | null;
          token_hash: string;
        };
        Update: {
          artisan_id?: string;
          channel?: string;
          created_at?: string;
          id?: string;
          last_opened_at?: string | null;
          open_count?: number;
          opened_at?: string | null;
          quote_id?: string;
          revoked_at?: string | null;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quote_links_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quote_links_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
        ];
      };
      quote_number_counters: {
        Row: {
          artisan_id: string;
          created_at: string;
          last_number: number;
          updated_at: string;
          year: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          last_number: number;
          updated_at?: string;
          year: number;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          last_number?: number;
          updated_at?: string;
          year?: number;
        };
        Relationships: [
          {
            foreignKeyName: "quote_number_counters_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      quote_reviews: {
        Row: {
          artisan_id: string;
          empreinte: string;
          laisses: string[];
          points: NonNullable<Json>;
          quote_id: string;
          relu_le: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          empreinte: string;
          laisses?: string[];
          points?: NonNullable<Json>;
          quote_id: string;
          relu_le?: string;
        };
        Update: {
          artisan_id?: string;
          empreinte?: string;
          laisses?: string[];
          points?: NonNullable<Json>;
          quote_id?: string;
          relu_le?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quote_reviews_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quote_reviews_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: true;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
        ];
      };
      quote_space_opens: {
        Row: {
          artisan_id: string;
          last_opened_at: string;
          open_count: number;
          opened_at: string;
          quote_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          last_opened_at?: string;
          open_count?: number;
          opened_at?: string;
          quote_id: string;
        };
        Update: {
          artisan_id?: string;
          last_opened_at?: string;
          open_count?: number;
          opened_at?: string;
          quote_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quote_space_opens_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quote_space_opens_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: true;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
        ];
      };
      quote_technical_note_costs: {
        Row: {
          artisan_id: string;
          money: NonNullable<Json>;
          quote_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          money: NonNullable<Json>;
          quote_id: string;
        };
        Update: {
          artisan_id?: string;
          money?: NonNullable<Json>;
          quote_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quote_technical_note_costs_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quote_technical_note_costs_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: true;
            referencedRelation: "quote_technical_notes";
            referencedColumns: ["quote_id"];
          },
        ];
      };
      quote_technical_notes: {
        Row: {
          artisan_id: string;
          chantier_id: string;
          fingerprint: string | null;
          note: Json | null;
          quote_id: string;
          started_at: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          chantier_id: string;
          fingerprint?: string | null;
          note?: Json | null;
          quote_id: string;
          started_at?: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          chantier_id?: string;
          fingerprint?: string | null;
          note?: Json | null;
          quote_id?: string;
          started_at?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quote_technical_notes_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quote_technical_notes_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quote_technical_notes_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: true;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
        ];
      };
      quote_templates: {
        Row: {
          artisan_id: string;
          created_at: string;
          discount_percent_bp: number | null;
          id: string;
          lines: NonNullable<Json>;
          name: string;
          note: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          discount_percent_bp?: number | null;
          id?: string;
          lines: NonNullable<Json>;
          name: string;
          note?: string | null;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          discount_percent_bp?: number | null;
          id?: string;
          lines?: NonNullable<Json>;
          name?: string;
          note?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quote_templates_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      quotes: {
        Row: {
          artisan_id: string;
          chantier_id: string;
          client_message: string | null;
          created_at: string;
          discount_amount_cents: number | null;
          discount_ht_cents: number;
          discount_percent_bp: number | null;
          document: Json | null;
          duration_days: number | null;
          id: string;
          import_id: string | null;
          note: string | null;
          numero: string | null;
          payment_schedule: Json | null;
          refusal_reason: Database["public"]["Enums"]["quote_refusal_reason"] | null;
          responded_at: string | null;
          retention_mode: string | null;
          retention_percent: number | null;
          sent_at: string | null;
          signature_proof_path: string | null;
          signed_at: string | null;
          signed_pdf_path: string | null;
          start_date: string | null;
          status: Database["public"]["Enums"]["quote_status"];
          supersedes_id: string | null;
          total_ht_cents: number;
          total_ttc_cents: number;
          total_tva_cents: number;
          updated_at: string;
          valid_until: string | null;
          vat_breakdown: NonNullable<Json>;
          verified_at: string | null;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          chantier_id: string;
          client_message?: string | null;
          created_at?: string;
          discount_amount_cents?: number | null;
          discount_ht_cents?: number;
          discount_percent_bp?: number | null;
          document?: Json | null;
          duration_days?: number | null;
          id?: string;
          import_id?: string | null;
          note?: string | null;
          numero?: string | null;
          payment_schedule?: Json | null;
          refusal_reason?: Database["public"]["Enums"]["quote_refusal_reason"] | null;
          responded_at?: string | null;
          retention_mode?: string | null;
          retention_percent?: number | null;
          sent_at?: string | null;
          signature_proof_path?: string | null;
          signed_at?: string | null;
          signed_pdf_path?: string | null;
          start_date?: string | null;
          status?: Database["public"]["Enums"]["quote_status"];
          supersedes_id?: string | null;
          total_ht_cents?: number;
          total_ttc_cents?: number;
          total_tva_cents?: number;
          updated_at?: string;
          valid_until?: string | null;
          vat_breakdown?: NonNullable<Json>;
          verified_at?: string | null;
          version?: number;
        };
        Update: {
          artisan_id?: string;
          chantier_id?: string;
          client_message?: string | null;
          created_at?: string;
          discount_amount_cents?: number | null;
          discount_ht_cents?: number;
          discount_percent_bp?: number | null;
          document?: Json | null;
          duration_days?: number | null;
          id?: string;
          import_id?: string | null;
          note?: string | null;
          numero?: string | null;
          payment_schedule?: Json | null;
          refusal_reason?: Database["public"]["Enums"]["quote_refusal_reason"] | null;
          responded_at?: string | null;
          retention_mode?: string | null;
          retention_percent?: number | null;
          sent_at?: string | null;
          signature_proof_path?: string | null;
          signed_at?: string | null;
          signed_pdf_path?: string | null;
          start_date?: string | null;
          status?: Database["public"]["Enums"]["quote_status"];
          supersedes_id?: string | null;
          total_ht_cents?: number;
          total_ttc_cents?: number;
          total_tva_cents?: number;
          updated_at?: string;
          valid_until?: string | null;
          vat_breakdown?: NonNullable<Json>;
          verified_at?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "quotes_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotes_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotes_import_id_fkey";
            columns: ["import_id"];
            isOneToOne: false;
            referencedRelation: "data_imports";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotes_supersedes_id_fkey";
            columns: ["supersedes_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
        ];
      };
      rate_limits: {
        Row: {
          created_at: string;
          hits: number;
          id: string;
          key: string;
          updated_at: string;
          window_start: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          hits?: number;
          id?: string;
          key: string;
          updated_at?: string;
          window_start: string;
        };
        Update: {
          created_at?: string;
          hits?: number;
          id?: string;
          key?: string;
          updated_at?: string;
          window_start?: string;
        };
        Relationships: [];
      };
      received_einvoices: {
        Row: {
          artisan_id: string;
          created_at: string;
          expense_id: string | null;
          format: string;
          id: string;
          is_credit_note: boolean;
          issued_on: string;
          number: string;
          original_mime: string;
          original_path: string;
          piece_id: string | null;
          platform: string;
          platform_invoice_id: string;
          preceding_invoice: string | null;
          refusal_note: string | null;
          refusal_reason: string | null;
          refused_at: string | null;
          status: string;
          status_attempts: number;
          status_error: string | null;
          status_sent_at: string | null;
          status_to_send: string | null;
          supplier_name: string;
          supplier_siren: string | null;
          supplier_vat_number: string | null;
          total_ttc_cents: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          expense_id?: string | null;
          format: string;
          id?: string;
          is_credit_note?: boolean;
          issued_on: string;
          number: string;
          original_mime: string;
          original_path: string;
          piece_id?: string | null;
          platform: string;
          platform_invoice_id: string;
          preceding_invoice?: string | null;
          refusal_note?: string | null;
          refusal_reason?: string | null;
          refused_at?: string | null;
          status?: string;
          status_attempts?: number;
          status_error?: string | null;
          status_sent_at?: string | null;
          status_to_send?: string | null;
          supplier_name: string;
          supplier_siren?: string | null;
          supplier_vat_number?: string | null;
          total_ttc_cents: number;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          expense_id?: string | null;
          format?: string;
          id?: string;
          is_credit_note?: boolean;
          issued_on?: string;
          number?: string;
          original_mime?: string;
          original_path?: string;
          piece_id?: string | null;
          platform?: string;
          platform_invoice_id?: string;
          preceding_invoice?: string | null;
          refusal_note?: string | null;
          refusal_reason?: string | null;
          refused_at?: string | null;
          status?: string;
          status_attempts?: number;
          status_error?: string | null;
          status_sent_at?: string | null;
          status_to_send?: string | null;
          supplier_name?: string;
          supplier_siren?: string | null;
          supplier_vat_number?: string | null;
          total_ttc_cents?: number;
        };
        Relationships: [
          {
            foreignKeyName: "received_einvoices_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "received_einvoices_expense_id_fkey";
            columns: ["expense_id"];
            isOneToOne: false;
            referencedRelation: "expenses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "received_einvoices_piece_id_fkey";
            columns: ["piece_id"];
            isOneToOne: true;
            referencedRelation: "expense_pieces";
            referencedColumns: ["id"];
          },
        ];
      };
      reception_number_counters: {
        Row: {
          artisan_id: string;
          created_at: string;
          last_number: number;
          updated_at: string;
          year: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          last_number: number;
          updated_at?: string;
          year: number;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          last_number?: number;
          updated_at?: string;
          year?: number;
        };
        Relationships: [
          {
            foreignKeyName: "reception_number_counters_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      reception_photos: {
        Row: {
          author_id: string | null;
          chantier_id: string;
          created_at: string;
          id: string;
          phase: string;
          storage_path: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          chantier_id: string;
          created_at?: string;
          id?: string;
          phase: string;
          storage_path: string;
        };
        Update: {
          author_id?: string | null;
          chantier_id?: string;
          created_at?: string;
          id?: string;
          phase?: string;
          storage_path?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reception_photos_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      reception_settings: {
        Row: {
          closed_dates: string[];
          holidays_closed: boolean;
          hours: NonNullable<Json>;
          id: boolean;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          closed_dates?: string[];
          holidays_closed?: boolean;
          hours?: NonNullable<Json>;
          id?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          closed_dates?: string[];
          holidays_closed?: boolean;
          hours?: NonNullable<Json>;
          id?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      receptions: {
        Row: {
          artisan_id: string;
          chantier_id: string;
          created_at: string;
          document: NonNullable<Json>;
          id: string;
          issued_on: string;
          lift_escalated_at: string | null;
          lift_message: string | null;
          lift_reminded_at: string | null;
          lift_signaled_at: string | null;
          lifted_at: string | null;
          numero: string;
          quote_id: string;
          reserves: string | null;
          signature_proof_path: string | null;
          signed_at: string | null;
          signed_pdf_path: string | null;
          status: Database["public"]["Enums"]["reception_status"];
          updated_at: string;
          with_reserves: boolean;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          chantier_id: string;
          created_at?: string;
          document: NonNullable<Json>;
          id?: string;
          issued_on: string;
          lift_escalated_at?: string | null;
          lift_message?: string | null;
          lift_reminded_at?: string | null;
          lift_signaled_at?: string | null;
          lifted_at?: string | null;
          numero: string;
          quote_id: string;
          reserves?: string | null;
          signature_proof_path?: string | null;
          signed_at?: string | null;
          signed_pdf_path?: string | null;
          status?: Database["public"]["Enums"]["reception_status"];
          updated_at?: string;
          with_reserves: boolean;
        };
        Update: {
          artisan_id?: string;
          chantier_id?: string;
          created_at?: string;
          document?: NonNullable<Json>;
          id?: string;
          issued_on?: string;
          lift_escalated_at?: string | null;
          lift_message?: string | null;
          lift_reminded_at?: string | null;
          lift_signaled_at?: string | null;
          lifted_at?: string | null;
          numero?: string;
          quote_id?: string;
          reserves?: string | null;
          signature_proof_path?: string | null;
          signed_at?: string | null;
          signed_pdf_path?: string | null;
          status?: Database["public"]["Enums"]["reception_status"];
          updated_at?: string;
          with_reserves?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "receptions_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receptions_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: true;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receptions_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
        ];
      };
      recruitment_meetings: {
        Row: {
          active: boolean;
          capacity: number;
          created_at: string;
          created_by: string | null;
          duration_minutes: number;
          id: string;
          meet_url: string;
          starts_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          capacity?: number;
          created_at?: string;
          created_by?: string | null;
          duration_minutes?: number;
          id?: string;
          meet_url: string;
          starts_at: string;
        };
        Update: {
          active?: boolean;
          capacity?: number;
          created_at?: string;
          created_by?: string | null;
          duration_minutes?: number;
          id?: string;
          meet_url?: string;
          starts_at?: string;
        };
        Relationships: [];
      };
      regions: {
        Row: {
          code: string;
          created_at: string;
          nom: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          nom: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          nom?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      request_call_attempts: {
        Row: {
          created_at: string;
          id: string;
          request_id: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          request_id: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          request_id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "request_call_attempts_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      request_reports: {
        Row: {
          artisan_id: string;
          auto: boolean;
          calls_count: number;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          detail: string | null;
          first_attempt_at: string | null;
          id: string;
          last_attempt_at: string | null;
          messages_count: number;
          project_id: string;
          reason: Database["public"]["Enums"]["request_report_reason"];
          request_id: string;
          status: Database["public"]["Enums"]["request_report_status"];
          ticket_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          auto?: boolean;
          calls_count?: number;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          detail?: string | null;
          first_attempt_at?: string | null;
          id?: string;
          last_attempt_at?: string | null;
          messages_count?: number;
          project_id: string;
          reason: Database["public"]["Enums"]["request_report_reason"];
          request_id: string;
          status?: Database["public"]["Enums"]["request_report_status"];
          ticket_id?: string | null;
        };
        Update: {
          artisan_id?: string;
          auto?: boolean;
          calls_count?: number;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          detail?: string | null;
          first_attempt_at?: string | null;
          id?: string;
          last_attempt_at?: string | null;
          messages_count?: number;
          project_id?: string;
          reason?: Database["public"]["Enums"]["request_report_reason"];
          request_id?: string;
          status?: Database["public"]["Enums"]["request_report_status"];
          ticket_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "request_reports_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "request_reports_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "request_reports_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: true;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "request_reports_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      requests: {
        Row: {
          artisan_id: string;
          callback_from: string | null;
          callback_mode: Database["public"]["Enums"]["callback_mode"];
          callback_to: string | null;
          cancellation_comment: string | null;
          cancellation_reason: Database["public"]["Enums"]["client_cancel_reason"] | null;
          cancelled_at: string | null;
          contact_phone: string;
          created_at: string;
          expires_at: string;
          hors_zone: boolean;
          id: string;
          message: string | null;
          particulier_id: string;
          phone_verified: boolean;
          project_id: string;
          refusal_detail: string | null;
          refusal_reason: Database["public"]["Enums"]["refusal_reason"] | null;
          responded_at: string | null;
          status: Database["public"]["Enums"]["request_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          callback_from?: string | null;
          callback_mode?: Database["public"]["Enums"]["callback_mode"];
          callback_to?: string | null;
          cancellation_comment?: string | null;
          cancellation_reason?: Database["public"]["Enums"]["client_cancel_reason"] | null;
          cancelled_at?: string | null;
          contact_phone: string;
          created_at?: string;
          expires_at?: string;
          hors_zone?: boolean;
          id?: string;
          message?: string | null;
          particulier_id: string;
          phone_verified?: boolean;
          project_id: string;
          refusal_detail?: string | null;
          refusal_reason?: Database["public"]["Enums"]["refusal_reason"] | null;
          responded_at?: string | null;
          status?: Database["public"]["Enums"]["request_status"];
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          callback_from?: string | null;
          callback_mode?: Database["public"]["Enums"]["callback_mode"];
          callback_to?: string | null;
          cancellation_comment?: string | null;
          cancellation_reason?: Database["public"]["Enums"]["client_cancel_reason"] | null;
          cancelled_at?: string | null;
          contact_phone?: string;
          created_at?: string;
          expires_at?: string;
          hors_zone?: boolean;
          id?: string;
          message?: string | null;
          particulier_id?: string;
          phone_verified?: boolean;
          project_id?: string;
          refusal_detail?: string | null;
          refusal_reason?: Database["public"]["Enums"]["refusal_reason"] | null;
          responded_at?: string | null;
          status?: Database["public"]["Enums"]["request_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "requests_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "requests_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      reviews: {
        Row: {
          artisan_id: string;
          author_name: string;
          chantier_id: string;
          cleanliness: number | null;
          comment: string;
          communication: number;
          created_at: string;
          delays: number;
          experience_on: string;
          id: string;
          moderated_at: string | null;
          moderated_by: string | null;
          moderation_reason: string | null;
          particulier_id: string;
          quality: number;
          replied_at: string | null;
          reply: string | null;
          score: number;
          status: Database["public"]["Enums"]["review_status"];
          updated_at: string;
          value_for_money: Database["public"]["Enums"]["value_for_money"];
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          author_name: string;
          chantier_id: string;
          cleanliness?: number | null;
          comment: string;
          communication: number;
          created_at?: string;
          delays: number;
          experience_on: string;
          id?: string;
          moderated_at?: string | null;
          moderated_by?: string | null;
          moderation_reason?: string | null;
          particulier_id: string;
          quality: number;
          replied_at?: string | null;
          reply?: string | null;
          score: number;
          status?: Database["public"]["Enums"]["review_status"];
          updated_at?: string;
          value_for_money: Database["public"]["Enums"]["value_for_money"];
        };
        Update: {
          artisan_id?: string;
          author_name?: string;
          chantier_id?: string;
          cleanliness?: number | null;
          comment?: string;
          communication?: number;
          created_at?: string;
          delays?: number;
          experience_on?: string;
          id?: string;
          moderated_at?: string | null;
          moderated_by?: string | null;
          moderation_reason?: string | null;
          particulier_id?: string;
          quality?: number;
          replied_at?: string | null;
          reply?: string | null;
          score?: number;
          status?: Database["public"]["Enums"]["review_status"];
          updated_at?: string;
          value_for_money?: Database["public"]["Enums"]["value_for_money"];
        };
        Relationships: [
          {
            foreignKeyName: "reviews_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: true;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      reward_claims: {
        Row: {
          address: string;
          artisan_id: string;
          city: string;
          country: string;
          created_at: string;
          id: string;
          jacket_size: string;
          level: number;
          pants_size: string;
          phone: string;
          ticket_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          address: string;
          artisan_id: string;
          city: string;
          country: string;
          created_at?: string;
          id?: string;
          jacket_size: string;
          level: number;
          pants_size: string;
          phone: string;
          ticket_id?: string | null;
        };
        Update: {
          address?: string;
          artisan_id?: string;
          city?: string;
          country?: string;
          created_at?: string;
          id?: string;
          jacket_size?: string;
          level?: number;
          pants_size?: string;
          phone?: string;
          ticket_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reward_claims_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_claims_level_fkey";
            columns: ["level"];
            isOneToOne: false;
            referencedRelation: "gamification_levels";
            referencedColumns: ["level"];
          },
          {
            foreignKeyName: "reward_claims_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      rooms: {
        Row: {
          active: boolean;
          code: string;
          created_at: string;
          id: string;
          label: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          code: string;
          created_at?: string;
          id?: string;
          label: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          code?: string;
          created_at?: string;
          id?: string;
          label?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      secretary_calls: {
        Row: {
          alerted_at: string | null;
          artisan_id: string;
          call_id: string;
          caller_name: string | null;
          caller_phone: string | null;
          caller_phone_captured: boolean;
          channel: string;
          chantier_id: string | null;
          city: string | null;
          client_id: string | null;
          created_at: string;
          created_client_id: string | null;
          details: NonNullable<Json>;
          done_at: string | null;
          duration_s: number | null;
          id: string;
          outcome: string;
          started_at: string;
          summary: string | null;
          transcript: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          alerted_at?: string | null;
          artisan_id: string;
          call_id: string;
          caller_name?: string | null;
          caller_phone?: string | null;
          caller_phone_captured?: boolean;
          channel?: string;
          chantier_id?: string | null;
          city?: string | null;
          client_id?: string | null;
          created_at?: string;
          created_client_id?: string | null;
          details?: NonNullable<Json>;
          done_at?: string | null;
          duration_s?: number | null;
          id?: string;
          outcome?: string;
          started_at?: string;
          summary?: string | null;
          transcript?: NonNullable<Json>;
        };
        Update: {
          alerted_at?: string | null;
          artisan_id?: string;
          call_id?: string;
          caller_name?: string | null;
          caller_phone?: string | null;
          caller_phone_captured?: boolean;
          channel?: string;
          chantier_id?: string | null;
          city?: string | null;
          client_id?: string | null;
          created_at?: string;
          created_client_id?: string | null;
          details?: NonNullable<Json>;
          done_at?: string | null;
          duration_s?: number | null;
          id?: string;
          outcome?: string;
          started_at?: string;
          summary?: string | null;
          transcript?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "secretary_calls_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "secretary_calls_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "secretary_calls_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "secretary_calls_created_client_id_fkey";
            columns: ["created_client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      secretary_line_checks: {
        Row: {
          artisan_id: string;
          created_at: string;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          id?: string;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "secretary_line_checks_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      secretary_messages: {
        Row: {
          appointment_at: string | null;
          artisan_id: string;
          blocked_slot_id: string | null;
          call_id: string;
          caller_name: string;
          caller_phone: string;
          caller_phone_captured: boolean;
          cancelled_at: string | null;
          channel: string;
          city: string | null;
          created_at: string;
          done_at: string | null;
          id: string;
          kind: string;
          moved_from: string | null;
          reason: string;
          urgent: boolean;
        };
        ComputedFields: never;
        Insert: {
          appointment_at?: string | null;
          artisan_id: string;
          blocked_slot_id?: string | null;
          call_id: string;
          caller_name: string;
          caller_phone: string;
          caller_phone_captured?: boolean;
          cancelled_at?: string | null;
          channel?: string;
          city?: string | null;
          created_at?: string;
          done_at?: string | null;
          id?: string;
          kind: string;
          moved_from?: string | null;
          reason: string;
          urgent?: boolean;
        };
        Update: {
          appointment_at?: string | null;
          artisan_id?: string;
          blocked_slot_id?: string | null;
          call_id?: string;
          caller_name?: string;
          caller_phone?: string;
          caller_phone_captured?: boolean;
          cancelled_at?: string | null;
          channel?: string;
          city?: string | null;
          created_at?: string;
          done_at?: string | null;
          id?: string;
          kind?: string;
          moved_from?: string | null;
          reason?: string;
          urgent?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "secretary_messages_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "secretary_messages_blocked_slot_id_fkey";
            columns: ["blocked_slot_id"];
            isOneToOne: false;
            referencedRelation: "artisan_blocked_slots";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "secretary_messages_call_id_fkey";
            columns: ["call_id"];
            isOneToOne: false;
            referencedRelation: "secretary_calls";
            referencedColumns: ["call_id"];
          },
        ];
      };
      secretary_numbers: {
        Row: {
          active: boolean;
          artisan_id: string | null;
          created_at: string;
          e164: string;
          id: string;
          kind: string;
          provider: string;
          vapi_phone_number_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          artisan_id?: string | null;
          created_at?: string;
          e164: string;
          id?: string;
          kind: string;
          provider?: string;
          vapi_phone_number_id?: string | null;
        };
        Update: {
          active?: boolean;
          artisan_id?: string | null;
          created_at?: string;
          e164?: string;
          id?: string;
          kind?: string;
          provider?: string;
          vapi_phone_number_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "secretary_numbers_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      secretary_settings: {
        Row: {
          announce_closed: boolean;
          artisan_id: string;
          can_book: boolean;
          display_name: string | null;
          forward_line: string | null;
          forward_mode: string | null;
          greeting: string | null;
          instructions: string | null;
          line_verified_at: string | null;
          notice: string | null;
          notice_until: string | null;
          paused: boolean;
          screen_spam: boolean;
          sms_caller: boolean;
          spoken_name: string | null;
          transfer_night: boolean;
          transfer_urgent: boolean;
          updated_at: string;
          urgent_phone: string | null;
          visit_minutes: number;
          voice: string;
        };
        ComputedFields: never;
        Insert: {
          announce_closed?: boolean;
          artisan_id: string;
          can_book?: boolean;
          display_name?: string | null;
          forward_line?: string | null;
          forward_mode?: string | null;
          greeting?: string | null;
          instructions?: string | null;
          line_verified_at?: string | null;
          notice?: string | null;
          notice_until?: string | null;
          paused?: boolean;
          screen_spam?: boolean;
          sms_caller?: boolean;
          spoken_name?: string | null;
          transfer_night?: boolean;
          transfer_urgent?: boolean;
          updated_at?: string;
          urgent_phone?: string | null;
          visit_minutes?: number;
          voice?: string;
        };
        Update: {
          announce_closed?: boolean;
          artisan_id?: string;
          can_book?: boolean;
          display_name?: string | null;
          forward_line?: string | null;
          forward_mode?: string | null;
          greeting?: string | null;
          instructions?: string | null;
          line_verified_at?: string | null;
          notice?: string | null;
          notice_until?: string | null;
          paused?: boolean;
          screen_spam?: boolean;
          sms_caller?: boolean;
          spoken_name?: string | null;
          transfer_night?: boolean;
          transfer_urgent?: boolean;
          updated_at?: string;
          urgent_phone?: string | null;
          visit_minutes?: number;
          voice?: string;
        };
        Relationships: [
          {
            foreignKeyName: "secretary_settings_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      secretary_sms: {
        Row: {
          artisan_id: string;
          call_id: string;
          created_at: string;
          id: string;
          kind: string;
          message_id: string | null;
          recipient: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          call_id: string;
          created_at?: string;
          id?: string;
          kind: string;
          message_id?: string | null;
          recipient: string;
          status?: string;
        };
        Update: {
          artisan_id?: string;
          call_id?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          message_id?: string | null;
          recipient?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "secretary_sms_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "secretary_sms_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "secretary_messages";
            referencedColumns: ["id"];
          },
        ];
      };
      secretary_spam_calls: {
        Row: {
          artisan_id: string;
          call_id: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          call_id: string;
          created_at?: string;
        };
        Update: {
          artisan_id?: string;
          call_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "secretary_spam_calls_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      secretary_transfers: {
        Row: {
          artisan_id: string;
          brief: string;
          call_id: string;
          caller_phone: string | null;
          created_at: string;
          destination: string;
          id: string;
          launched_at: string | null;
          sms_text: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          brief: string;
          call_id: string;
          caller_phone?: string | null;
          created_at?: string;
          destination: string;
          id?: string;
          launched_at?: string | null;
          sms_text: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          brief?: string;
          call_id?: string;
          caller_phone?: string | null;
          created_at?: string;
          destination?: string;
          id?: string;
          launched_at?: string | null;
          sms_text?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "secretary_transfers_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      signature_requests: {
        Row: {
          amendment_id: string | null;
          completed_at: string | null;
          consents: NonNullable<Json>;
          created_at: string;
          external_submission_id: string | null;
          external_submitter_id: string | null;
          id: string;
          provider: string;
          quote_id: string | null;
          reception_id: string | null;
          signing_url: string | null;
          status: Database["public"]["Enums"]["signature_request_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amendment_id?: string | null;
          completed_at?: string | null;
          consents: NonNullable<Json>;
          created_at?: string;
          external_submission_id?: string | null;
          external_submitter_id?: string | null;
          id?: string;
          provider?: string;
          quote_id?: string | null;
          reception_id?: string | null;
          signing_url?: string | null;
          status?: Database["public"]["Enums"]["signature_request_status"];
          updated_at?: string;
        };
        Update: {
          amendment_id?: string | null;
          completed_at?: string | null;
          consents?: NonNullable<Json>;
          created_at?: string;
          external_submission_id?: string | null;
          external_submitter_id?: string | null;
          id?: string;
          provider?: string;
          quote_id?: string | null;
          reception_id?: string | null;
          signing_url?: string | null;
          status?: Database["public"]["Enums"]["signature_request_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "signature_requests_amendment_id_fkey";
            columns: ["amendment_id"];
            isOneToOne: false;
            referencedRelation: "quote_amendments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "signature_requests_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "signature_requests_reception_id_fkey";
            columns: ["reception_id"];
            isOneToOne: false;
            referencedRelation: "receptions";
            referencedColumns: ["id"];
          },
        ];
      };
      software_access: {
        Row: {
          artisan_id: string;
          cancel_at_period_end: boolean;
          current_period_end: string | null;
          jobs_requested_at: string | null;
          opened_at: string;
          options: string[];
          options_fin: NonNullable<Json>;
          past_due_since: string | null;
          status: string;
          stripe_subscription_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          cancel_at_period_end?: boolean;
          current_period_end?: string | null;
          jobs_requested_at?: string | null;
          opened_at?: string;
          options?: string[];
          options_fin?: NonNullable<Json>;
          past_due_since?: string | null;
          status?: string;
          stripe_subscription_id?: string | null;
        };
        Update: {
          artisan_id?: string;
          cancel_at_period_end?: boolean;
          current_period_end?: string | null;
          jobs_requested_at?: string | null;
          opened_at?: string;
          options?: string[];
          options_fin?: NonNullable<Json>;
          past_due_since?: string | null;
          status?: string;
          stripe_subscription_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "software_access_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      software_options: {
        Row: {
          agents: NonNullable<Json>;
          code: string;
          detail: string;
          nom: string;
          ordre: number;
          ouverte: boolean;
          prix_mensuel_ht_centimes: number;
          stripe_lookup_key: string;
        };
        ComputedFields: never;
        Insert: {
          agents: NonNullable<Json>;
          code: string;
          detail: string;
          nom: string;
          ordre?: number;
          ouverte?: boolean;
          prix_mensuel_ht_centimes: number;
          stripe_lookup_key: string;
        };
        Update: {
          agents?: NonNullable<Json>;
          code?: string;
          detail?: string;
          nom?: string;
          ordre?: number;
          ouverte?: boolean;
          prix_mensuel_ht_centimes?: number;
          stripe_lookup_key?: string;
        };
        Relationships: [];
      };
      subscription_contract_templates: {
        Row: {
          active: boolean;
          corps: NonNullable<Json>;
          created_at: string;
          provisoire: boolean;
          titre: string;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          corps: NonNullable<Json>;
          created_at?: string;
          provisoire?: boolean;
          titre: string;
          version: string;
        };
        Update: {
          active?: boolean;
          corps?: NonNullable<Json>;
          created_at?: string;
          provisoire?: boolean;
          titre?: string;
          version?: string;
        };
        Relationships: [];
      };
      subscription_contracts: {
        Row: {
          artisan_id: string;
          code_promo: string | null;
          conditions: NonNullable<Json>;
          created_at: string;
          engagement_le: string | null;
          engagement_texte: string | null;
          entreprise: NonNullable<Json>;
          external_submission_id: string | null;
          external_submitter_id: string | null;
          id: string;
          plan_code: string;
          proof_path: string | null;
          signed_at: string | null;
          signed_pdf_path: string | null;
          signing_url: string | null;
          status: string;
          template_version: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          code_promo?: string | null;
          conditions: NonNullable<Json>;
          created_at?: string;
          engagement_le?: string | null;
          engagement_texte?: string | null;
          entreprise: NonNullable<Json>;
          external_submission_id?: string | null;
          external_submitter_id?: string | null;
          id?: string;
          plan_code: string;
          proof_path?: string | null;
          signed_at?: string | null;
          signed_pdf_path?: string | null;
          signing_url?: string | null;
          status?: string;
          template_version: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          artisan_id?: string;
          code_promo?: string | null;
          conditions?: NonNullable<Json>;
          created_at?: string;
          engagement_le?: string | null;
          engagement_texte?: string | null;
          entreprise?: NonNullable<Json>;
          external_submission_id?: string | null;
          external_submitter_id?: string | null;
          id?: string;
          plan_code?: string;
          proof_path?: string | null;
          signed_at?: string | null;
          signed_pdf_path?: string | null;
          signing_url?: string | null;
          status?: string;
          template_version?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subscription_contracts_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscription_contracts_plan_code_fkey";
            columns: ["plan_code"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "subscription_contracts_template_version_fkey";
            columns: ["template_version"];
            isOneToOne: false;
            referencedRelation: "subscription_contract_templates";
            referencedColumns: ["version"];
          },
        ];
      };
      subscription_term_acceptances: {
        Row: {
          accepted_at: string;
          artisan_id: string;
          cgv_version: string;
          id: string;
          periodicite: string;
          plan_code: string | null;
          texte: string;
          user_id: string;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string;
          artisan_id: string;
          cgv_version: string;
          id?: string;
          periodicite: string;
          plan_code?: string | null;
          texte: string;
          user_id: string;
          version: string;
        };
        Update: {
          accepted_at?: string;
          artisan_id?: string;
          cgv_version?: string;
          id?: string;
          periodicite?: string;
          plan_code?: string | null;
          texte?: string;
          user_id?: string;
          version?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subscription_term_acceptances_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscription_term_acceptances_plan_code_fkey";
            columns: ["plan_code"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["code"];
          },
        ];
      };
      subscriptions: {
        Row: {
          arret_demande_le: string | null;
          arret_effet_le: string | null;
          artisan_id: string;
          cancel_at: string | null;
          cancel_at_period_end: boolean;
          created_at: string;
          current_period_end: string | null;
          ended_at: string | null;
          engagement_version: string | null;
          essai_demarre_le: string | null;
          first_paid_at: string | null;
          id: string;
          motif_arret: string | null;
          past_due_since: string | null;
          periodicite: string;
          plan_code: string | null;
          status: string;
          stripe_customer_id: string;
          stripe_subscription_id: string;
          trial_end: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          arret_demande_le?: string | null;
          arret_effet_le?: string | null;
          artisan_id: string;
          cancel_at?: string | null;
          cancel_at_period_end?: boolean;
          created_at?: string;
          current_period_end?: string | null;
          ended_at?: string | null;
          engagement_version?: string | null;
          essai_demarre_le?: string | null;
          first_paid_at?: string | null;
          id?: string;
          motif_arret?: string | null;
          past_due_since?: string | null;
          periodicite?: string;
          plan_code?: string | null;
          status: string;
          stripe_customer_id: string;
          stripe_subscription_id: string;
          trial_end?: string | null;
          updated_at?: string;
        };
        Update: {
          arret_demande_le?: string | null;
          arret_effet_le?: string | null;
          artisan_id?: string;
          cancel_at?: string | null;
          cancel_at_period_end?: boolean;
          created_at?: string;
          current_period_end?: string | null;
          ended_at?: string | null;
          engagement_version?: string | null;
          essai_demarre_le?: string | null;
          first_paid_at?: string | null;
          id?: string;
          motif_arret?: string | null;
          past_due_since?: string | null;
          periodicite?: string;
          plan_code?: string | null;
          status?: string;
          stripe_customer_id?: string;
          stripe_subscription_id?: string;
          trial_end?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subscriptions_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: true;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscriptions_plan_code_fkey";
            columns: ["plan_code"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["code"];
          },
        ];
      };
      team_instructions: {
        Row: {
          artisan_id: string;
          author_id: string | null;
          body: string;
          chantier_id: string | null;
          created_at: string;
          done_at: string | null;
          done_note: string | null;
          due_on: string;
          id: string;
          notify_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          author_id?: string | null;
          body: string;
          chantier_id?: string | null;
          created_at?: string;
          done_at?: string | null;
          done_note?: string | null;
          due_on: string;
          id?: string;
          notify_at?: string | null;
          user_id: string;
        };
        Update: {
          artisan_id?: string;
          author_id?: string | null;
          body?: string;
          chantier_id?: string | null;
          created_at?: string;
          done_at?: string | null;
          done_note?: string | null;
          due_on?: string;
          id?: string;
          notify_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "team_instructions_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "team_instructions_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      team_rights: {
        Row: {
          key: string;
          level: number;
          role: Database["public"]["Enums"]["app_role"];
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          level: number;
          role: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          key?: string;
          level?: number;
          role?: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      team_task_claims: {
        Row: {
          created_at: string;
          kind: string;
          ref_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          kind: string;
          ref_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          kind?: string;
          ref_id?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      tender_chat_messages: {
        Row: {
          artisan_id: string;
          author_id: string | null;
          content: string;
          created_at: string;
          id: string;
          result: Json | null;
          role: string;
          tender_id: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          author_id?: string | null;
          content: string;
          created_at?: string;
          id?: string;
          result?: Json | null;
          role: string;
          tender_id: string;
        };
        Update: {
          artisan_id?: string;
          author_id?: string | null;
          content?: string;
          created_at?: string;
          id?: string;
          result?: Json | null;
          role?: string;
          tender_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tender_chat_messages_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tender_chat_messages_tender_id_fkey";
            columns: ["tender_id"];
            isOneToOne: false;
            referencedRelation: "tenders";
            referencedColumns: ["id"];
          },
        ];
      };
      tender_documents: {
        Row: {
          created_at: string;
          id: string;
          kind: string;
          name: string;
          pages: string[];
          path: string;
          tender_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          kind: string;
          name: string;
          pages: string[];
          path: string;
          tender_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: string;
          name?: string;
          pages?: string[];
          path?: string;
          tender_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tender_documents_tender_id_fkey";
            columns: ["tender_id"];
            isOneToOne: false;
            referencedRelation: "tenders";
            referencedColumns: ["id"];
          },
        ];
      };
      tender_lines: {
        Row: {
          added: boolean;
          architect_quantity_milli: number | null;
          code: string | null;
          designation: string;
          id: string;
          kind: string;
          lot: string | null;
          option: boolean | null;
          position: number;
          price_reference: string | null;
          price_source: string | null;
          quantity_detail: string | null;
          quantity_marks: Json | null;
          quantity_milli: number | null;
          quantity_source: string | null;
          revision: Json | null;
          sheet_row: number | null;
          tender_id: string;
          unit: Database["public"]["Enums"]["quote_unit"] | null;
          unit_label: string | null;
          unit_price_ht_cents: number | null;
        };
        ComputedFields: never;
        Insert: {
          added?: boolean;
          architect_quantity_milli?: number | null;
          code?: string | null;
          designation: string;
          id?: string;
          kind: string;
          lot?: string | null;
          option?: boolean | null;
          position: number;
          price_reference?: string | null;
          price_source?: string | null;
          quantity_detail?: string | null;
          quantity_marks?: Json | null;
          quantity_milli?: number | null;
          quantity_source?: string | null;
          revision?: Json | null;
          sheet_row?: number | null;
          tender_id: string;
          unit?: Database["public"]["Enums"]["quote_unit"] | null;
          unit_label?: string | null;
          unit_price_ht_cents?: number | null;
        };
        Update: {
          added?: boolean;
          architect_quantity_milli?: number | null;
          code?: string | null;
          designation?: string;
          id?: string;
          kind?: string;
          lot?: string | null;
          option?: boolean | null;
          position?: number;
          price_reference?: string | null;
          price_source?: string | null;
          quantity_detail?: string | null;
          quantity_marks?: Json | null;
          quantity_milli?: number | null;
          quantity_source?: string | null;
          revision?: Json | null;
          sheet_row?: number | null;
          tender_id?: string;
          unit?: Database["public"]["Enums"]["quote_unit"] | null;
          unit_label?: string | null;
          unit_price_ht_cents?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "tender_lines_tender_id_fkey";
            columns: ["tender_id"];
            isOneToOne: false;
            referencedRelation: "tenders";
            referencedColumns: ["id"];
          },
        ];
      };
      tender_plan_readings: {
        Row: {
          artisan_id: string;
          created_at: string;
          id: string;
          tender_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          id?: string;
          tender_id?: string | null;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          id?: string;
          tender_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tender_plan_readings_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tender_plan_readings_tender_id_fkey";
            columns: ["tender_id"];
            isOneToOne: false;
            referencedRelation: "tenders";
            referencedColumns: ["id"];
          },
        ];
      };
      tender_rooms: {
        Row: {
          area_cm2: number | null;
          ceiling: string | null;
          ceiling_note: string | null;
          file_index: number | null;
          floor: string | null;
          floor_note: string | null;
          habitable: boolean;
          height_mm: number | null;
          id: string;
          level: string | null;
          name: string;
          page: number | null;
          perimeter_mm: number | null;
          position: number;
          revision: Json | null;
          source: string;
          tender_id: string;
          tile_height_mm: number | null;
          uncertain: boolean;
          walls: string | null;
          walls_note: string | null;
          wet: boolean;
        };
        ComputedFields: never;
        Insert: {
          area_cm2?: number | null;
          ceiling?: string | null;
          ceiling_note?: string | null;
          file_index?: number | null;
          floor?: string | null;
          floor_note?: string | null;
          habitable?: boolean;
          height_mm?: number | null;
          id?: string;
          level?: string | null;
          name: string;
          page?: number | null;
          perimeter_mm?: number | null;
          position: number;
          revision?: Json | null;
          source: string;
          tender_id: string;
          tile_height_mm?: number | null;
          uncertain?: boolean;
          walls?: string | null;
          walls_note?: string | null;
          wet?: boolean;
        };
        Update: {
          area_cm2?: number | null;
          ceiling?: string | null;
          ceiling_note?: string | null;
          file_index?: number | null;
          floor?: string | null;
          floor_note?: string | null;
          habitable?: boolean;
          height_mm?: number | null;
          id?: string;
          level?: string | null;
          name?: string;
          page?: number | null;
          perimeter_mm?: number | null;
          position?: number;
          revision?: Json | null;
          source?: string;
          tender_id?: string;
          tile_height_mm?: number | null;
          uncertain?: boolean;
          walls?: string | null;
          walls_note?: string | null;
          wet?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "tender_rooms_tender_id_fkey";
            columns: ["tender_id"];
            isOneToOne: false;
            referencedRelation: "tenders";
            referencedColumns: ["id"];
          },
        ];
      };
      tender_works: {
        Row: {
          building: string | null;
          detail: string | null;
          file_index: number | null;
          id: string;
          kind: string;
          name: string;
          page: number | null;
          position: number;
          quantity_milli: number | null;
          removal: boolean;
          revision: Json | null;
          room: string | null;
          source: string;
          tender_id: string;
          trade_code: string | null;
          uncertain: boolean;
        };
        ComputedFields: never;
        Insert: {
          building?: string | null;
          detail?: string | null;
          file_index?: number | null;
          id?: string;
          kind: string;
          name: string;
          page?: number | null;
          position: number;
          quantity_milli?: number | null;
          removal?: boolean;
          revision?: Json | null;
          room?: string | null;
          source: string;
          tender_id: string;
          trade_code?: string | null;
          uncertain?: boolean;
        };
        Update: {
          building?: string | null;
          detail?: string | null;
          file_index?: number | null;
          id?: string;
          kind?: string;
          name?: string;
          page?: number | null;
          position?: number;
          quantity_milli?: number | null;
          removal?: boolean;
          revision?: Json | null;
          room?: string | null;
          source?: string;
          tender_id?: string;
          trade_code?: string | null;
          uncertain?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "tender_works_tender_id_fkey";
            columns: ["tender_id"];
            isOneToOne: false;
            referencedRelation: "tenders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tender_works_trade_code_fkey";
            columns: ["trade_code"];
            isOneToOne: false;
            referencedRelation: "trades";
            referencedColumns: ["code"];
          },
        ];
      };
      tenders: {
        Row: {
          artisan_id: string;
          client_name: string | null;
          created_at: string;
          dpgf_version: Json | null;
          due_on: string | null;
          id: string;
          imported_at: string | null;
          name: string;
          plan_building: Json | null;
          plan_checks: NonNullable<Json>;
          plan_counts: NonNullable<Json>;
          plan_files: NonNullable<Json>;
          plan_files_read: number;
          plan_levels: NonNullable<Json>;
          plan_lots_idle: string[];
          plan_marks: NonNullable<Json>;
          plan_page_labels: NonNullable<Json>;
          plan_pages: NonNullable<Json>;
          plan_scale: string | null;
          plan_symbol_legend: NonNullable<Json>;
          plan_symbols: NonNullable<Json>;
          plan_tender_id: string | null;
          plan_traces: NonNullable<Json>;
          plan_trades: string[];
          quantities_checked_at: string | null;
          sheet: NonNullable<Json>;
          source_kind: string | null;
          source_name: string | null;
          source_path: string | null;
          status: Database["public"]["Enums"]["tender_status"];
          updated_at: string;
          vat_rate_bp: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          client_name?: string | null;
          created_at?: string;
          dpgf_version?: Json | null;
          due_on?: string | null;
          id?: string;
          imported_at?: string | null;
          name: string;
          plan_building?: Json | null;
          plan_checks?: NonNullable<Json>;
          plan_counts?: NonNullable<Json>;
          plan_files?: NonNullable<Json>;
          plan_files_read?: number;
          plan_levels?: NonNullable<Json>;
          plan_lots_idle?: string[];
          plan_marks?: NonNullable<Json>;
          plan_page_labels?: NonNullable<Json>;
          plan_pages?: NonNullable<Json>;
          plan_scale?: string | null;
          plan_symbol_legend?: NonNullable<Json>;
          plan_symbols?: NonNullable<Json>;
          plan_tender_id?: string | null;
          plan_traces?: NonNullable<Json>;
          plan_trades?: string[];
          quantities_checked_at?: string | null;
          sheet?: NonNullable<Json>;
          source_kind?: string | null;
          source_name?: string | null;
          source_path?: string | null;
          status?: Database["public"]["Enums"]["tender_status"];
          updated_at?: string;
          vat_rate_bp?: number;
        };
        Update: {
          artisan_id?: string;
          client_name?: string | null;
          created_at?: string;
          dpgf_version?: Json | null;
          due_on?: string | null;
          id?: string;
          imported_at?: string | null;
          name?: string;
          plan_building?: Json | null;
          plan_checks?: NonNullable<Json>;
          plan_counts?: NonNullable<Json>;
          plan_files?: NonNullable<Json>;
          plan_files_read?: number;
          plan_levels?: NonNullable<Json>;
          plan_lots_idle?: string[];
          plan_marks?: NonNullable<Json>;
          plan_page_labels?: NonNullable<Json>;
          plan_pages?: NonNullable<Json>;
          plan_scale?: string | null;
          plan_symbol_legend?: NonNullable<Json>;
          plan_symbols?: NonNullable<Json>;
          plan_tender_id?: string | null;
          plan_traces?: NonNullable<Json>;
          plan_trades?: string[];
          quantities_checked_at?: string | null;
          sheet?: NonNullable<Json>;
          source_kind?: string | null;
          source_name?: string | null;
          source_path?: string | null;
          status?: Database["public"]["Enums"]["tender_status"];
          updated_at?: string;
          vat_rate_bp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "tenders_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tenders_plan_tender_id_fkey";
            columns: ["plan_tender_id"];
            isOneToOne: false;
            referencedRelation: "tenders";
            referencedColumns: ["id"];
          },
        ];
      };
      test_codes: {
        Row: {
          code: string;
          created_at: string;
          created_by: string | null;
          disabled_at: string | null;
          expires_at: string;
          id: string;
          max_uses: number;
          uses: number;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          created_by?: string | null;
          disabled_at?: string | null;
          expires_at: string;
          id?: string;
          max_uses: number;
          uses?: number;
        };
        Update: {
          code?: string;
          created_at?: string;
          created_by?: string | null;
          disabled_at?: string | null;
          expires_at?: string;
          id?: string;
          max_uses?: number;
          uses?: number;
        };
        Relationships: [];
      };
      ticket_messages: {
        Row: {
          author_id: string | null;
          body: string | null;
          created_at: string;
          from_staff: boolean;
          id: string;
          storage_path: string | null;
          ticket_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          body?: string | null;
          created_at?: string;
          from_staff: boolean;
          id?: string;
          storage_path?: string | null;
          ticket_id: string;
        };
        Update: {
          author_id?: string | null;
          body?: string | null;
          created_at?: string;
          from_staff?: boolean;
          id?: string;
          storage_path?: string | null;
          ticket_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ticket_messages_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      ticket_notes: {
        Row: {
          author_id: string | null;
          body: string;
          created_at: string;
          id: string;
          ticket_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          body: string;
          created_at?: string;
          id?: string;
          ticket_id: string;
          updated_at?: string;
        };
        Update: {
          author_id?: string | null;
          body?: string;
          created_at?: string;
          id?: string;
          ticket_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ticket_notes_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      tickets: {
        Row: {
          category: Database["public"]["Enums"]["dispute_category"] | null;
          chantier_id: string | null;
          contact_email: string;
          contact_phone: string | null;
          created_at: string;
          due_at: string;
          handled_by: string | null;
          id: string;
          junk_at: string | null;
          message: string | null;
          message_id: string | null;
          overdue_notified_at: string | null;
          project_id: string | null;
          resolved_at: string | null;
          review_id: string | null;
          status: Database["public"]["Enums"]["ticket_status"];
          subject: string | null;
          type: Database["public"]["Enums"]["ticket_type"];
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          category?: Database["public"]["Enums"]["dispute_category"] | null;
          chantier_id?: string | null;
          contact_email: string;
          contact_phone?: string | null;
          created_at?: string;
          due_at?: string;
          handled_by?: string | null;
          id?: string;
          junk_at?: string | null;
          message?: string | null;
          message_id?: string | null;
          overdue_notified_at?: string | null;
          project_id?: string | null;
          resolved_at?: string | null;
          review_id?: string | null;
          status?: Database["public"]["Enums"]["ticket_status"];
          subject?: string | null;
          type: Database["public"]["Enums"]["ticket_type"];
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          category?: Database["public"]["Enums"]["dispute_category"] | null;
          chantier_id?: string | null;
          contact_email?: string;
          contact_phone?: string | null;
          created_at?: string;
          due_at?: string;
          handled_by?: string | null;
          id?: string;
          junk_at?: string | null;
          message?: string | null;
          message_id?: string | null;
          overdue_notified_at?: string | null;
          project_id?: string | null;
          resolved_at?: string | null;
          review_id?: string | null;
          status?: Database["public"]["Enums"]["ticket_status"];
          subject?: string | null;
          type?: Database["public"]["Enums"]["ticket_type"];
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tickets_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_review_id_fkey";
            columns: ["review_id"];
            isOneToOne: false;
            referencedRelation: "reviews";
            referencedColumns: ["id"];
          },
        ];
      };
      trades: {
        Row: {
          active: boolean;
          code: string;
          created_at: string;
          id: string;
          label: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          code: string;
          created_at?: string;
          id?: string;
          label: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          code?: string;
          created_at?: string;
          id?: string;
          label?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      transfer_notices: {
        Row: {
          amendment_id: string | null;
          amount_cents: number;
          artisan_id: string;
          chantier_id: string;
          created_at: string;
          due_key: string;
          id: string;
          invoice_id: string | null;
          kind: string;
          resolved_at: string | null;
          source: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          amendment_id?: string | null;
          amount_cents: number;
          artisan_id: string;
          chantier_id: string;
          created_at?: string;
          due_key: string;
          id?: string;
          invoice_id?: string | null;
          kind: string;
          resolved_at?: string | null;
          source: string;
          status?: string;
        };
        Update: {
          amendment_id?: string | null;
          amount_cents?: number;
          artisan_id?: string;
          chantier_id?: string;
          created_at?: string;
          due_key?: string;
          id?: string;
          invoice_id?: string | null;
          kind?: string;
          resolved_at?: string | null;
          source?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "transfer_notices_amendment_id_fkey";
            columns: ["amendment_id"];
            isOneToOne: false;
            referencedRelation: "quote_amendments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transfer_notices_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transfer_notices_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transfer_notices_invoice_id_fkey";
            columns: ["invoice_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["id"];
          },
        ];
      };
      verified_phones: {
        Row: {
          phone: string;
          user_id: string;
          verified_at: string;
        };
        ComputedFields: never;
        Insert: {
          phone: string;
          user_id: string;
          verified_at?: string;
        };
        Update: {
          phone?: string;
          user_id?: string;
          verified_at?: string;
        };
        Relationships: [];
      };
      visit_call_refusals: {
        Row: {
          artisan_id: string;
          created_at: string;
          phone_hash: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          phone_hash: string;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          phone_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "visit_call_refusals_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      visit_calls: {
        Row: {
          answer: string | null;
          appointment_id: string;
          artisan_id: string;
          created_at: string;
          ended_at: string | null;
          id: string;
          note: string | null;
          phone: string | null;
          requested_by: string | null;
          seconds: number | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          answer?: string | null;
          appointment_id: string;
          artisan_id: string;
          created_at?: string;
          ended_at?: string | null;
          id?: string;
          note?: string | null;
          phone?: string | null;
          requested_by?: string | null;
          seconds?: number | null;
          status?: string;
        };
        Update: {
          answer?: string | null;
          appointment_id?: string;
          artisan_id?: string;
          created_at?: string;
          ended_at?: string | null;
          id?: string;
          note?: string | null;
          phone?: string | null;
          requested_by?: string | null;
          seconds?: number | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "visit_calls_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visit_calls_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      visit_photos: {
        Row: {
          author_id: string | null;
          chantier_id: string;
          created_at: string;
          id: string;
          storage_path: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          chantier_id: string;
          created_at?: string;
          id?: string;
          storage_path: string;
        };
        Update: {
          author_id?: string | null;
          chantier_id?: string;
          created_at?: string;
          id?: string;
          storage_path?: string;
        };
        Relationships: [
          {
            foreignKeyName: "visit_photos_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      voice_alerts: {
        Row: {
          artisan_id: string;
          level: string;
          month: string;
          sent_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          level: string;
          month: string;
          sent_at?: string;
        };
        Update: {
          artisan_id?: string;
          level?: string;
          month?: string;
          sent_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "voice_alerts_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      voice_credits: {
        Row: {
          amount_ht_cents: number | null;
          artisan_id: string;
          created_at: string;
          created_by: string | null;
          expired_processed_at: string | null;
          expires_at: string | null;
          id: string;
          reason: string;
          reference: string | null;
          seconds: number;
          stripe_session_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_ht_cents?: number | null;
          artisan_id: string;
          created_at?: string;
          created_by?: string | null;
          expired_processed_at?: string | null;
          expires_at?: string | null;
          id?: string;
          reason: string;
          reference?: string | null;
          seconds: number;
          stripe_session_id?: string | null;
        };
        Update: {
          amount_ht_cents?: number | null;
          artisan_id?: string;
          created_at?: string;
          created_by?: string | null;
          expired_processed_at?: string | null;
          expires_at?: string | null;
          id?: string;
          reason?: string;
          reference?: string | null;
          seconds?: number;
          stripe_session_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "voice_credits_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      voice_quote_drafts: {
        Row: {
          artisan_id: string;
          call_id: string;
          chantier_id: string;
          created_at: string;
          id: string;
          lines: NonNullable<Json>;
          settled_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          call_id: string;
          chantier_id: string;
          created_at?: string;
          id?: string;
          lines: NonNullable<Json>;
          settled_at?: string | null;
          updated_at?: string;
        };
        Update: {
          artisan_id?: string;
          call_id?: string;
          chantier_id?: string;
          created_at?: string;
          id?: string;
          lines?: NonNullable<Json>;
          settled_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "voice_quote_drafts_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "voice_quote_drafts_chantier_id_fkey";
            columns: ["chantier_id"];
            isOneToOne: false;
            referencedRelation: "chantiers";
            referencedColumns: ["id"];
          },
        ];
      };
      voice_topup_offers: {
        Row: {
          active: boolean;
          code: string;
          created_at: string;
          minutes: number;
          nom: string;
          ordre: number;
          prix_ht_centimes: number;
          stripe_lookup_key: string;
          updated_at: string;
          validite_mois: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          code: string;
          created_at?: string;
          minutes: number;
          nom: string;
          ordre?: number;
          prix_ht_centimes: number;
          stripe_lookup_key: string;
          updated_at?: string;
          validite_mois?: number;
        };
        Update: {
          active?: boolean;
          code?: string;
          created_at?: string;
          minutes?: number;
          nom?: string;
          ordre?: number;
          prix_ht_centimes?: number;
          stripe_lookup_key?: string;
          updated_at?: string;
          validite_mois?: number;
        };
        Relationships: [];
      };
      voice_usage: {
        Row: {
          agent: string;
          artisan_id: string;
          call_id: string;
          created_at: string;
          id: string;
          month: string;
          screened: boolean;
          seconds: number;
        };
        ComputedFields: never;
        Insert: {
          agent: string;
          artisan_id: string;
          call_id: string;
          created_at?: string;
          id?: string;
          month: string;
          screened?: boolean;
          seconds: number;
        };
        Update: {
          agent?: string;
          artisan_id?: string;
          call_id?: string;
          created_at?: string;
          id?: string;
          month?: string;
          screened?: boolean;
          seconds?: number;
        };
        Relationships: [
          {
            foreignKeyName: "voice_usage_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
        ];
      };
      voice_work_requests: {
        Row: {
          created_at: string;
          email: string;
          first_name: string;
          id: string;
          phone: string;
          phone_verified: boolean;
          project_id: string;
          transfer_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email: string;
          first_name: string;
          id?: string;
          phone: string;
          phone_verified?: boolean;
          project_id: string;
          transfer_id: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          first_name?: string;
          id?: string;
          phone?: string;
          phone_verified?: boolean;
          project_id?: string;
          transfer_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "voice_work_requests_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: true;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "voice_work_requests_transfer_id_fkey";
            columns: ["transfer_id"];
            isOneToOne: true;
            referencedRelation: "project_transfers";
            referencedColumns: ["id"];
          },
        ];
      };
      weather_days: {
        Row: {
          jour: string;
          pluie_a: number | null;
          pluie_de: number | null;
          pluie_mm: number;
          pluie_pct: number;
          rafales: number;
          risques: string[];
          station: string;
          t_max: number;
          t_min: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          jour: string;
          pluie_a?: number | null;
          pluie_de?: number | null;
          pluie_mm: number;
          pluie_pct: number;
          rafales: number;
          risques?: string[];
          station: string;
          t_max: number;
          t_min: number;
          updated_at?: string;
        };
        Update: {
          jour?: string;
          pluie_a?: number | null;
          pluie_de?: number | null;
          pluie_mm?: number;
          pluie_pct?: number;
          rafales?: number;
          risques?: string[];
          station?: string;
          t_max?: number;
          t_min?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "weather_days_station_fkey";
            columns: ["station"];
            isOneToOne: false;
            referencedRelation: "weather_stations";
            referencedColumns: ["id"];
          },
        ];
      };
      weather_stations: {
        Row: {
          id: string;
          location: unknown;
          nom: string;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          location: unknown;
          nom: string;
        };
        Update: {
          id?: string;
          location?: unknown;
          nom?: string;
        };
        Relationships: [];
      };
      web_push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          id: string;
          last_seen_at: string;
          p256dh: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          last_seen_at?: string;
          p256dh: string;
          user_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          id?: string;
          last_seen_at?: string;
          p256dh?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      webhook_events: {
        Row: {
          created_at: string;
          failed_at: string | null;
          failures: number;
          id: string;
          last_error: string | null;
          processed_at: string | null;
          received_at: string;
          source: string;
          type: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          failed_at?: string | null;
          failures?: number;
          id: string;
          last_error?: string | null;
          processed_at?: string | null;
          received_at?: string;
          source?: string;
          type: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          failed_at?: string | null;
          failures?: number;
          id?: string;
          last_error?: string | null;
          processed_at?: string | null;
          received_at?: string;
          source?: string;
          type?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      work_types: {
        Row: {
          active: boolean;
          code: string;
          created_at: string;
          id: string;
          label: string;
          sort_order: number;
          trade_code: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          code: string;
          created_at?: string;
          id?: string;
          label: string;
          sort_order?: number;
          trade_code: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          code?: string;
          created_at?: string;
          id?: string;
          label?: string;
          sort_order?: number;
          trade_code?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "work_types_trade_code_fkey";
            columns: ["trade_code"];
            isOneToOne: false;
            referencedRelation: "trades";
            referencedColumns: ["code"];
          },
        ];
      };
      xp_events: {
        Row: {
          artisan_id: string;
          created_at: string;
          id: string;
          objective_code: string;
          xp: number;
        };
        ComputedFields: never;
        Insert: {
          artisan_id: string;
          created_at?: string;
          id?: string;
          objective_code: string;
          xp: number;
        };
        Update: {
          artisan_id?: string;
          created_at?: string;
          id?: string;
          objective_code?: string;
          xp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "xp_events_artisan_id_fkey";
            columns: ["artisan_id"];
            isOneToOne: false;
            referencedRelation: "artisans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "xp_events_objective_code_fkey";
            columns: ["objective_code"];
            isOneToOne: false;
            referencedRelation: "gamification_objectives";
            referencedColumns: ["code"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_artisan_charter: {
        Args: {
          p_company: string;
          p_engagement_version?: string;
          p_ip?: string;
          p_rules_count: number;
          p_signature_path: string;
          p_signer_name: string;
          p_siret: string;
          p_version: string;
        };
        Returns: string;
      };
      accountant_exports_due: {
        Args: { p_limit?: number; p_today?: string };
        Returns: {
          artisan_id: string;
          email: string;
          include_expenses: boolean;
          include_invoices: boolean;
          period: Database["public"]["Enums"]["accountant_period"];
          period_end: string;
          period_start: string;
        }[];
      };
      add_artisan_absence: {
        Args: { p_ends_on: string; p_label?: string; p_starts_on: string };
        Returns: string;
      };
      add_artisan_blocked_slot: {
        Args: { p_date: string; p_end: string; p_label?: string; p_start: string };
        Returns: string;
      };
      add_expense_email_piece: {
        Args: {
          p_artisan_id: string;
          p_attachment_id: string;
          p_document_mime: string;
          p_document_path: string;
          p_email_id: string;
        };
        Returns: string;
      };
      add_expense_piece: {
        Args: {
          p_artisan_id: string;
          p_chantier_id: string;
          p_document_mime: string;
          p_document_path: string;
          p_note: string;
          p_reading: Json;
          p_source: Database["public"]["Enums"]["expense_piece_source"];
          p_user_id: string;
        };
        Returns: string;
      };
      add_received_einvoice: {
        Args: {
          p_artisan_id: string;
          p_columns: Json;
          p_format: string;
          p_original_mime: string;
          p_original_path: string;
          p_pdf_path: string;
          p_platform: string;
          p_platform_invoice_id: string;
          p_record: Json;
        };
        Returns: string;
      };
      add_ticket_message: { Args: { p_body: string; p_ticket_id: string }; Returns: string };
      admin_acquisition_codes: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active: boolean;
          canal: Database["public"]["Enums"]["acquisition_channel"];
          code: string;
          created_at: string;
          id: string;
          inscrits: number;
          libelle: string;
          member_id: string;
          member_nom: string;
          valides: number;
        }[];
      };
      admin_activity: {
        Args: { p_kinds?: string[]; p_limit?: number; p_offset?: number };
        Returns: {
          details: Json;
          kind: string;
          occurred_at: string;
        }[];
      };
      admin_add_commercial_zone: {
        Args: { p_code: string; p_commercial: string };
        Returns: undefined;
      };
      admin_add_reference: {
        Args: { p_code: string; p_kind: string; p_label: string; p_trade_code?: string };
        Returns: undefined;
      };
      admin_ai_summary: { Args: { p_days?: number }; Returns: Json };
      admin_artisan_activity: { Args: { p_artisan_id: string }; Returns: Json };
      admin_artisan_menao_score: { Args: { p_artisan_id: string }; Returns: Json };
      admin_artisan_prepared_signup: { Args: { p_artisan: string }; Returns: Json };
      admin_artisan_referral: { Args: { p_artisan_id: string }; Returns: Json };
      admin_assistant_usage: {
        Args: { p_month?: string };
        Returns: {
          artisan_id: string;
          cout_cents: number;
          eleve: boolean;
          entreprise: string;
          formule: string;
          incluses: number;
          questions: number;
          secondes_telephone: number;
          secondes_voix: number;
        }[];
      };
      admin_audit_counts: { Args: { p_query?: string }; Returns: Json };
      admin_audit_log: {
        Args: { p_filter?: string; p_limit?: number; p_offset?: number; p_query?: string };
        Returns: {
          acteur: string;
          action: string;
          automatique: boolean;
          categorie: string;
          cible: string;
          created_at: string;
          data: Json;
          lien_id: string;
          lien_type: string;
          log_id: string;
          target_type: string;
          total: number;
        }[];
      };
      admin_cancel_commercial_bonus: {
        Args: { p_id: string; p_reason: string };
        Returns: undefined;
      };
      admin_cancel_partner_commission: {
        Args: { p_id: string; p_reason: string };
        Returns: undefined;
      };
      admin_cancel_recruitment_meeting: { Args: { p_id: string }; Returns: number };
      admin_cancel_referral: { Args: { p_id: string; p_reason: string }; Returns: undefined };
      admin_candidate_test_context: { Args: { p_id: string }; Returns: string };
      admin_chantier_counts: { Args: { p_query?: string }; Returns: Json };
      admin_chantiers: {
        Args: {
          p_limit?: number;
          p_offset?: number;
          p_query?: string;
          p_statuses?: Database["public"]["Enums"]["chantier_status"][];
        };
        Returns: {
          artisan: string;
          artisan_id: string;
          chantier_id: string;
          client: string;
          created_at: string;
          derniere_activite: string;
          devis_ttc_cents: number;
          paye_cents: number;
          status: Database["public"]["Enums"]["chantier_status"];
          title: string;
          total: number;
          ville: string;
        }[];
      };
      admin_clear_commission_review: { Args: { p_id: string }; Returns: undefined };
      admin_close_dispute: {
        Args: { p_message: string; p_outcome: string; p_ticket_id: string };
        Returns: undefined;
      };
      admin_commercial_bonuses_to_pay: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_cents: number;
          artisan: string;
          code: string;
          commercial: string;
          id: string;
          kind: Database["public"]["Enums"]["commercial_bonus_kind"];
          validated_at: string;
        }[];
      };
      admin_commercial_coach: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_commercial_code_available: { Args: { p_code: string }; Returns: boolean };
      admin_commercial_demo: {
        Args: Record<PropertyKey, never>;
        Returns: {
          enabled: boolean;
          key: string;
          rotated_at: string;
        }[];
      };
      admin_commercial_detail: { Args: { p_id: string }; Returns: Json };
      admin_commercial_funnel: { Args: { p_from: string; p_to: string }; Returns: Json };
      admin_commercial_pace: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_commercial_statement: { Args: { p_id: string }; Returns: Json };
      admin_commercial_statements: { Args: { p_month?: string }; Returns: Json };
      admin_commercials: {
        Args: Record<PropertyKey, never>;
        Returns: {
          code: string;
          created_at: string;
          email: string;
          id: string;
          nom: string;
          signups: number;
          status: Database["public"]["Enums"]["commercial_status"];
          validated: number;
        }[];
      };
      admin_commercials_dashboard: {
        Args: Record<PropertyKey, never>;
        Returns: {
          code: string;
          email: string;
          followed: number;
          id: string;
          nom: string;
          paid_cents: number;
          pending_bonuses: number;
          signups: number;
          status: Database["public"]["Enums"]["commercial_status"];
          subscribed: number;
          to_pay_cents: number;
          validated: number;
          zone_codes_postaux: string[];
        }[];
      };
      admin_commercials_onboarding: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_complete_spot_check: {
        Args: { p_id: string; p_insurer_called?: boolean; p_note?: string; p_result: string };
        Returns: undefined;
      };
      admin_control_tower: { Args: { p_month?: string }; Returns: Json };
      admin_copy_launch_tasks: { Args: { p_from: string; p_to: string }; Returns: number };
      admin_create_challenge: {
        Args: {
          p_ends_on: string;
          p_reward?: string;
          p_starts_on: string;
          p_target: number;
          p_title: string;
        };
        Returns: string;
      };
      admin_create_test_code: {
        Args: { p_code: string; p_days: number; p_max_uses: number };
        Returns: string;
      };
      admin_cv_deletions_done: { Args: { p_paths: string[] }; Returns: undefined };
      admin_decide_artisan: {
        Args: {
          p_artisan_id: string;
          p_decision: Database["public"]["Enums"]["review_decision"];
          p_message?: string;
        };
        Returns: undefined;
      };
      admin_decline_candidate: { Args: { p_id: string }; Returns: undefined };
      admin_delete_announcement: { Args: { p_id: string }; Returns: undefined };
      admin_delete_launch_member: { Args: { p_id: string }; Returns: undefined };
      admin_delete_launch_task: { Args: { p_id: string }; Returns: undefined };
      admin_delete_test_account: { Args: { p_artisan_id: string }; Returns: undefined };
      admin_disable_test_code: { Args: { p_id: string }; Returns: undefined };
      admin_draw_spot_checks: { Args: Record<PropertyKey, never>; Returns: number };
      admin_einvoice_connections: {
        Args: Record<PropertyKey, never>;
        Returns: {
          artisan_id: string;
          connected_at: string;
          env: string;
          ereporting_by: string;
          ereporting_error: string;
          last_declaration_period_end: string;
          last_declaration_status: string;
          last_error: string;
          last_error_at: string;
          last_sync_at: string;
          raison_sociale: string;
          received_count: number;
          reports_failed: number;
          reports_sent: number;
          status: string;
          statuses_failed: number;
          statuses_pending: number;
        }[];
      };
      admin_einvoice_emissions: {
        Args: Record<PropertyKey, never>;
        Returns: {
          artisan_id: string;
          attempts: number;
          invoice_id: string;
          last_error: string;
          numero: string;
          raison_sociale: string;
          reason_code: string;
          state: string;
          updated_at: string;
        }[];
      };
      admin_einvoice_retry: { Args: { p_invoice_id: string }; Returns: undefined };
      admin_end_challenge: { Args: { p_id: string }; Returns: undefined };
      admin_erase_account: { Args: { p_user_id: string }; Returns: Json };
      admin_field_space_candidates: {
        Args: Record<PropertyKey, never>;
        Returns: {
          email: string;
          nom: string;
          user_id: string;
        }[];
      };
      admin_grant_voice_minutes: {
        Args: { p_artisan_id: string; p_minutes: number; p_note: string };
        Returns: undefined;
      };
      admin_hot_contacts: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_import_launch_plan: { Args: { p_plan: Json }; Returns: Json };
      admin_import_prospects: { Args: { p_rows: Json }; Returns: number };
      admin_job_size_stats: { Args: { p_days?: number }; Returns: Json };
      admin_launch_accounts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          email: string;
          member_id: string;
          nom: string;
          role: string;
          user_id: string;
        }[];
      };
      admin_launch_coverage: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_launch_figures: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_lead_targets: { Args: { p_artisan_id?: string; p_month?: string }; Returns: Json };
      admin_log_account_action: {
        Args: { p_action: string; p_user_id: string };
        Returns: undefined;
      };
      admin_mark_commercial_bonuses_paid: {
        Args: { p_ids: string[]; p_reference: string };
        Returns: number;
      };
      admin_mark_commercial_invoice_paid: {
        Args: { p_invoice: string; p_reference: string };
        Returns: undefined;
      };
      admin_mark_commissions_paid: {
        Args: { p_ids: string[]; p_reference: string };
        Returns: number;
      };
      admin_market: { Args: { p_days?: number }; Returns: Json };
      admin_menao_invoice_refuse: {
        Args: { p_id: string; p_note: string; p_reason: string };
        Returns: undefined;
      };
      admin_menao_invoice_retry: { Args: { p_id: string }; Returns: undefined };
      admin_moderate_message: {
        Args: { p_hide: boolean; p_message_id: string; p_reason: string };
        Returns: undefined;
      };
      admin_moderate_review: {
        Args: {
          p_reason: string;
          p_review_id: string;
          p_status: Database["public"]["Enums"]["review_status"];
        };
        Returns: undefined;
      };
      admin_move_reference: {
        Args: { p_code: string; p_kind: string; p_up: boolean };
        Returns: undefined;
      };
      admin_new_artisans: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_open_field_space: { Args: { p_code: string; p_user_id: string }; Returns: string };
      admin_overview: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_partner_funnel: { Args: { p_partner_id: string }; Returns: Json };
      admin_partners: {
        Args: Record<PropertyKey, never>;
        Returns: {
          artisans: number;
          code: string;
          created_at: string;
          id: string;
          nom: string;
          paid_cents: number;
          paying: number;
          pending_cents: number;
          projects: number;
          qualified: number;
          status: Database["public"]["Enums"]["partner_status"];
          validated_cents: number;
        }[];
      };
      admin_payment_counts: { Args: { p_query?: string }; Returns: Json };
      admin_payment_summary: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_payments: {
        Args: { p_filter?: string; p_limit?: number; p_offset?: number; p_query?: string };
        Returns: {
          amount_cents: number;
          artisan: string;
          artisan_id: string;
          chantier: string;
          chantier_id: string;
          client: string;
          created_at: string;
          devis: string;
          kind: string;
          paid_at: string;
          payment_id: string;
          status: string;
          total: number;
        }[];
      };
      admin_people: {
        Args: { p_limit?: number; p_offset?: number; p_query?: string; p_role?: string };
        Returns: {
          artisan_id: string;
          created_at: string;
          email: string;
          last_sign_in_at: string;
          name: string;
          phone: string;
          role: string;
          total: number;
          user_id: string;
        }[];
      };
      admin_people_counts: { Args: { p_query?: string }; Returns: Json };
      admin_plan_usage: {
        Args: Record<PropertyKey, never>;
        Returns: {
          artisan_id: string;
          formule: string;
          limite: number;
          recues: number;
        }[];
      };
      admin_project_counts: { Args: { p_query?: string }; Returns: Json };
      admin_projects: {
        Args: { p_filter?: string; p_limit?: number; p_offset?: number; p_query?: string };
        Returns: {
          acceptees: number;
          chantier_id: string;
          client: string;
          created_at: string;
          demandes: number;
          en_attente: number;
          etape: string;
          metier: string;
          prochaine_echeance: string;
          project_id: string;
          total: number;
          ville: string;
        }[];
      };
      admin_prospect_coverage: {
        Args: { p_departement?: string };
        Returns: {
          code_postal: string;
          commune: string;
          covered: number;
          lat: number;
          lon: number;
          total: number;
        }[];
      };
      admin_prospects_summary: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_publish_announcement: {
        Args: {
          p_body: string;
          p_important?: boolean;
          p_link_label?: string;
          p_link_url?: string;
          p_title: string;
        };
        Returns: string;
      };
      admin_radiate_artisan: {
        Args: { p_artisan_id: string; p_reason: string };
        Returns: undefined;
      };
      admin_reactivate_account: { Args: { p_user_id: string }; Returns: undefined };
      admin_reactivate_artisan: { Args: { p_artisan_id: string }; Returns: undefined };
      admin_record_staff_invite: {
        Args: { p_role: Database["public"]["Enums"]["app_role"]; p_user_id: string };
        Returns: undefined;
      };
      admin_references: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_referral_summary: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_referrals: {
        Args: { p_filter?: string };
        Returns: {
          cancel_reason: string;
          created_at: string;
          gift: string;
          id: string;
          referred: string;
          referred_id: string;
          referred_month: Database["public"]["Enums"]["free_month_status"];
          referrer: string;
          referrer_id: string;
          referrer_month: Database["public"]["Enums"]["free_month_status"];
          rewarded_at: string;
          status: Database["public"]["Enums"]["referral_status"];
        }[];
      };
      admin_register_commercial: {
        Args: { p_code: string; p_nom: string; p_user_id: string };
        Returns: string;
      };
      admin_remove_staff: { Args: { p_user_id: string }; Returns: undefined };
      admin_rename_reference: {
        Args: { p_code: string; p_kind: string; p_label: string };
        Returns: undefined;
      };
      admin_renew_partner_dashboard: { Args: { p_id: string }; Returns: string };
      admin_review_document: {
        Args: {
          p_code?: string;
          p_document_id: string;
          p_reason?: string;
          p_status: Database["public"]["Enums"]["document_status"];
        };
        Returns: undefined;
      };
      admin_rotate_commercial_demo: { Args: Record<PropertyKey, never>; Returns: string };
      admin_save_acquisition_code: {
        Args: {
          p_active?: boolean;
          p_canal: Database["public"]["Enums"]["acquisition_channel"];
          p_code: string;
          p_id?: string;
          p_libelle: string;
          p_member_id?: string;
        };
        Returns: string;
      };
      admin_save_ad_campaign: {
        Args: {
          p_budget_jour: number;
          p_canal: Database["public"]["Enums"]["acquisition_channel"];
          p_code?: string;
          p_id?: string;
          p_lien?: string;
          p_nom: string;
          p_notes?: string;
          p_secteur: number;
          p_statut: string;
          p_trade_code: string;
        };
        Returns: string;
      };
      admin_save_ad_spend: {
        Args: { p_campaign_id: string; p_clics?: number; p_depense: number; p_jour: string };
        Returns: undefined;
      };
      admin_save_candidate_test: {
        Args: { p_id: string; p_persona: string; p_review: Json; p_score: number };
        Returns: undefined;
      };
      admin_save_commercial_alert_settings: {
        Args: { p_bloque_jours: number; p_fin_essai_jours: number; p_lien_jours: number };
        Returns: undefined;
      };
      admin_save_commercial_bonus_settings: {
        Args: {
          p_delai_validation_jours?: number;
          p_objectif_valides_mois?: number;
          p_prime_abonnement_centimes?: number;
          p_prime_abonnement_entreprise_centimes?: number;
          p_prime_abonnement_premium_centimes?: number;
          p_prime_validation_centimes?: number;
          p_prime_validation_pub_centimes?: number;
        };
        Returns: undefined;
      };
      admin_save_commercial_coach_settings: {
        Args: {
          p_monthly_budget_cents: number;
          p_phone_searches_day: number;
          p_voice_minutes_day: number;
        };
        Returns: undefined;
      };
      admin_save_help_settings: {
        Args: { p_meet_url: string; p_stalled_days: number };
        Returns: undefined;
      };
      admin_save_launch_member: {
        Args: {
          p_id?: string;
          p_kind: Database["public"]["Enums"]["launch_member_kind"];
          p_mission?: string;
          p_nom: string;
          p_objectif_valides?: number;
          p_ordre?: number;
          p_user_id?: string;
        };
        Returns: string;
      };
      admin_save_launch_settings: {
        Args: {
          p_debut_recrutement?: string;
          p_fin_recrutement?: string;
          p_seuil_couverture?: number;
          p_seuil_fiche_complete?: number;
        };
        Returns: undefined;
      };
      admin_save_launch_task: {
        Args: {
          p_categorie?: string;
          p_debut?: string;
          p_detail?: string;
          p_echeance?: string;
          p_id?: string;
          p_jalon?: boolean;
          p_member_id?: string;
          p_partage?: boolean;
          p_phase?: Database["public"]["Enums"]["launch_phase"];
          p_recurrence?: string;
          p_statut?: Database["public"]["Enums"]["launch_task_status"];
          p_titre: string;
        };
        Returns: string;
      };
      admin_save_pace_settings: {
        Args: {
          p_alerte_retard: boolean;
          p_classement_visible: boolean;
          p_debut_recrutement?: string;
          p_email_lundi: boolean;
          p_fin_recrutement?: string;
          p_objectif_valides?: number;
          p_repere_visites_jour: number;
          p_rythme_demarrage: number;
          p_rythme_semaine: number;
          p_semaines_demarrage: number;
        };
        Returns: undefined;
      };
      admin_save_partner: {
        Args: {
          p_code: string;
          p_contact_email: string;
          p_contact_phone?: string;
          p_id?: string;
          p_montant_abonne_centimes?: number;
          p_montant_demande_centimes?: number;
          p_nom: string;
          p_notes?: string;
          p_plafond_demandes_mois?: number;
          p_siret: string;
          p_status: Database["public"]["Enums"]["partner_status"];
        };
        Returns: string;
      };
      admin_save_partner_page: {
        Args: { p_id: string; p_message?: string; p_publique: boolean };
        Returns: undefined;
      };
      admin_save_partner_settings: {
        Args: {
          p_delai_validation_jours: number;
          p_montant_abonne_centimes?: number;
          p_montant_demande_centimes?: number;
          p_plafond_demandes_mois?: number;
        };
        Returns: undefined;
      };
      admin_save_reception_settings: {
        Args: { p_closed_dates: string[]; p_holidays_closed: boolean; p_hours: Json };
        Returns: undefined;
      };
      admin_save_request_settings: {
        Args: { p_opens_at: string; p_sms: boolean };
        Returns: undefined;
      };
      admin_search: {
        Args: { p_limit?: number; p_query: string };
        Returns: {
          detail: string;
          id: string;
          kind: string;
          label: string;
          tag: string;
        }[];
      };
      admin_secretary_pilots: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_send_candidate_demo: { Args: { p_id: string }; Returns: undefined };
      admin_set_ad_campaign_regie: {
        Args: { p_id: string; p_regie_id: string };
        Returns: undefined;
      };
      admin_set_commercial_contract: {
        Args: { p_commercial: string; p_signe_le: string };
        Returns: undefined;
      };
      admin_set_commercial_demo: { Args: { p_enabled: boolean }; Returns: undefined };
      admin_set_commercial_emploi: { Args: { p_emploi: string; p_id: string }; Returns: undefined };
      admin_set_commercial_lead: { Args: { p_id: string; p_on: boolean }; Returns: undefined };
      admin_set_commercial_pace: {
        Args: { p_commercial: string; p_rythme_raison?: string; p_rythme_semaine?: number };
        Returns: undefined;
      };
      admin_set_commercial_phone: { Args: { p_id: string; p_phone?: string }; Returns: undefined };
      admin_set_commercial_status: {
        Args: { p_id: string; p_status: Database["public"]["Enums"]["commercial_status"] };
        Returns: undefined;
      };
      admin_set_commercial_zone: { Args: { p_codes: string[]; p_id: string }; Returns: undefined };
      admin_set_google_reviews: {
        Args: { p_artisan_id: string; p_count: number; p_rating: number; p_url: string };
        Returns: undefined;
      };
      admin_set_lead_target: {
        Args: { p_artisan_id: string; p_objectif: number };
        Returns: undefined;
      };
      admin_set_platform_setting: { Args: { p_key: string; p_value: Json }; Returns: undefined };
      admin_set_reference_active: {
        Args: { p_active: boolean; p_code: string; p_kind: string };
        Returns: undefined;
      };
      admin_set_staff_role: {
        Args: { p_role: Database["public"]["Enums"]["app_role"]; p_user_id: string };
        Returns: undefined;
      };
      admin_set_team_right: {
        Args: { p_key: string; p_level: number; p_role: Database["public"]["Enums"]["app_role"] };
        Returns: undefined;
      };
      admin_staff_members: {
        Args: Record<PropertyKey, never>;
        Returns: {
          derniere_connexion: string;
          double_auth: boolean;
          email: string;
          invite_le: string;
          nom: string;
          prenom: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        }[];
      };
      admin_stalled_signups: {
        Args: Record<PropertyKey, never>;
        Returns: {
          artisan_id: string;
          depuis: string;
          derniere_relance: string;
          entreprise: string;
          etat: string;
          manque: string[];
          relances: number;
        }[];
      };
      admin_subscription_counts: { Args: { p_query?: string }; Returns: Json };
      admin_subscription_summary: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_subscriptions: {
        Args: { p_filter?: string; p_limit?: number; p_offset?: number; p_query?: string };
        Returns: {
          artisan: string;
          artisan_id: string;
          cancel_at_period_end: boolean;
          created_at: string;
          current_period_end: string;
          ended_at: string;
          formule: string;
          prix_cents: number;
          siret: string;
          situation: string;
          status: string;
          total: number;
          trial_end: string;
        }[];
      };
      admin_suspend_account: { Args: { p_reason: string; p_user_id: string }; Returns: undefined };
      admin_suspend_artisan: {
        Args: { p_artisan_id: string; p_reason: string };
        Returns: undefined;
      };
      admin_test_accounts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          artisan_id: string;
          code: string;
          created_at: string;
          nom: string;
          status: Database["public"]["Enums"]["artisan_status"];
        }[];
      };
      admin_ticket_conversation: {
        Args: { p_ticket_id: string };
        Returns: {
          author_name: string;
          author_side: string;
          body: string;
          created_at: string;
          hidden: boolean;
          kind: Database["public"]["Enums"]["message_kind"];
          message_id: string;
          moderation_reason: string;
          read_at: string;
          reported: boolean;
          storage_path: string;
        }[];
      };
      admin_transfer_prospects: { Args: { p_from: string; p_to?: string }; Returns: number };
      admin_user_account: { Args: { p_user_id: string }; Returns: Json };
      admin_user_emails: {
        Args: { p_user_ids: string[] };
        Returns: {
          email: string;
          user_id: string;
        }[];
      };
      admin_verify_certification: {
        Args: { p_certification_id: string; p_verified: boolean };
        Returns: undefined;
      };
      admin_voice_usage: {
        Args: { p_month?: string };
        Returns: {
          appels: number;
          artisan_id: string;
          entreprise: string;
          formule: string;
          secondes: number;
        }[];
      };
      admin_webhook_counts: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_webhook_events: {
        Args: { p_filter?: string; p_limit?: number; p_offset?: number };
        Returns: {
          etat: string;
          event_id: string;
          failed_at: string;
          failures: number;
          last_error: string;
          processed_at: string;
          received_at: string;
          source: string;
          total: number;
          type: string;
        }[];
      };
      amendment_document: { Args: { p_amendment_id: string }; Returns: Json };
      answer_showcase: {
        Args: { p_id: string; p_message?: string; p_ok: boolean };
        Returns: undefined;
      };
      answer_visit_confirmation: { Args: { p_answer: string; p_code: string }; Returns: string };
      apply_as_commercial: {
        Args: {
          p_availability: string;
          p_consent: boolean;
          p_cv_path: string;
          p_email: string;
          p_experience: string;
          p_first_name: string;
          p_last_name: string;
          p_legal_status: string;
          p_linkedin_url?: string;
          p_motivation: string;
          p_phone: string;
          p_sector: string;
          p_sees_artisans: boolean;
          p_source: string;
        };
        Returns: string;
      };
      artisan_add_chantier_message: {
        Args: { p_chantier_id: string; p_message: string };
        Returns: string;
      };
      artisan_add_plan_chat_works: {
        Args: { p_message_id: string; p_tender_id: string; p_works: Json };
        Returns: number;
      };
      artisan_add_plan_details: { Args: { p_details: Json; p_tender_id: string }; Returns: number };
      artisan_add_plan_files: { Args: { p_files: Json; p_tender_id: string }; Returns: number };
      artisan_add_plan_measures: {
        Args: { p_measures: Json; p_tender_id: string };
        Returns: number;
      };
      artisan_add_plan_reading: { Args: { p_reading: Json; p_tender_id: string }; Returns: number };
      artisan_add_tender_document: {
        Args: { p_name: string; p_pages: string[]; p_path: string; p_tender_id: string };
        Returns: string;
      };
      artisan_add_tender_lines: { Args: { p_lines: Json; p_tender_id: string }; Returns: number };
      artisan_adopt_menao_library: { Args: { p_trade_codes: string[] }; Returns: number };
      artisan_adopt_menao_works: {
        Args: { p_codes: string[] };
        Returns: {
          code: string;
          work_id: string;
        }[];
      };
      artisan_agenda_context: { Args: Record<PropertyKey, never>; Returns: Json };
      artisan_apply_invoice_prices: {
        Args: { p_add: string[]; p_seen: string[]; p_updates: Json };
        Returns: Json;
      };
      artisan_apply_plan_chat: {
        Args: { p_actions: number[]; p_changes: Json; p_message_id: string };
        Returns: undefined;
      };
      artisan_archive_client: {
        Args: { p_archived: boolean; p_client_id: string };
        Returns: undefined;
      };
      artisan_archive_invoices: { Args: { p_import_id: string; p_rows: Json }; Returns: Json };
      artisan_archived_invoices: { Args: Record<PropertyKey, never>; Returns: Json };
      artisan_calendar_events: {
        Args: { p_token: string };
        Returns: {
          chantier_id: string;
          ends_at: string;
          ends_on: string;
          item_id: string;
          kind: string;
          place: string;
          starts_at: string;
          starts_on: string;
          title: string;
        }[];
      };
      artisan_cancel_amendment: { Args: { p_id: string }; Returns: undefined };
      artisan_cancel_chantier: {
        Args: {
          p_chantier_id: string;
          p_reason: string;
          p_report?: Database["public"]["Enums"]["artisan_report_kind"];
        };
        Returns: undefined;
      };
      artisan_cancel_import: { Args: { p_import_id: string }; Returns: Json };
      artisan_cancel_visit:
        | { Args: { p_appointment: string; p_reason: string }; Returns: undefined }
        | { Args: { p_chantier_id: string }; Returns: undefined };
      artisan_chantier_detail: { Args: { p_chantier_id: string }; Returns: Json };
      artisan_chantier_profits: {
        Args: { p_chantier_id?: string };
        Returns: {
          chantier_id: string;
          expense_count: number;
          expenses_ht_cents: number;
          planned_purchases_cents: number;
          signed_at: string;
          signed_ht_cents: number;
        }[];
      };
      artisan_chantiers: {
        Args: Record<PropertyKey, never>;
        Returns: {
          adresse: string;
          appointment_at: string;
          chantier_id: string;
          client_first_name: string;
          client_id: string;
          client_last_name: string;
          code_postal: string;
          created_at: string;
          origin: string;
          particulier_id: string;
          photo_path: string;
          request_id: string;
          request_photo_path: string;
          start_at: string;
          status: Database["public"]["Enums"]["chantier_status"];
          title: string;
          trade_code: string;
          ville_nom: string;
          works_end_at: string;
        }[];
      };
      artisan_check_plan_point: {
        Args: {
          p_height_mm?: number;
          p_key: string;
          p_target?: string;
          p_tender_id: string;
          p_value?: number;
        };
        Returns: undefined;
      };
      artisan_check_tender_quantities: {
        Args: { p_checked: boolean; p_tender_id: string };
        Returns: undefined;
      };
      artisan_choose_plan: { Args: { p_plan: string }; Returns: undefined };
      artisan_claim_retention: { Args: { p_chantier_id: string }; Returns: string };
      artisan_claim_reward: {
        Args: {
          p_address: string;
          p_city: string;
          p_country: string;
          p_jacket_size: string;
          p_level: number;
          p_pants_size: string;
          p_phone: string;
        };
        Returns: string;
      };
      artisan_clients: {
        Args: Record<PropertyKey, never>;
        Returns: {
          adresse: string;
          archived: boolean;
          chantiers: number;
          client_id: string;
          code_postal: string;
          company_name: string;
          display_name: string;
          email: string;
          first_name: string;
          kind: string;
          last_activity_at: string;
          last_chantier_id: string;
          last_name: string;
          notes: string;
          origin: string;
          phone: string;
          signed_ttc_cents: number;
          siren: string;
          vat_number: string;
          ville_nom: string;
        }[];
      };
      artisan_close_import: { Args: { p_force?: boolean; p_import_id: string }; Returns: boolean };
      artisan_confirm_planning: { Args: Record<PropertyKey, never>; Returns: string };
      artisan_confirm_start: {
        Args: { p_chantier_id: string; p_date: string; p_time: string };
        Returns: undefined;
      };
      artisan_confirm_transfer: { Args: { p_notice_id: string }; Returns: string };
      artisan_create_client_chantier: {
        Args: {
          p_adresse?: string;
          p_client_id: string;
          p_code_postal?: string;
          p_title: string;
          p_ville_nom?: string;
        };
        Returns: string;
      };
      artisan_create_plan_tender: {
        Args: {
          p_client_name?: string;
          p_due_on?: string;
          p_files: Json;
          p_name: string;
          p_trades: string[];
        };
        Returns: string;
      };
      artisan_create_tender: {
        Args: {
          p_client_name?: string;
          p_due_on?: string;
          p_name: string;
          p_source_name?: string;
          p_source_path?: string;
        };
        Returns: string;
      };
      artisan_declare_finished: { Args: { p_chantier_id: string }; Returns: undefined };
      artisan_delete_amendment: { Args: { p_id: string }; Returns: undefined };
      artisan_delete_dictation: { Args: { p_chantier_id: string }; Returns: undefined };
      artisan_delete_expense: { Args: { p_expense_id: string }; Returns: string };
      artisan_delete_quote_template: { Args: { p_id: string }; Returns: undefined };
      artisan_delete_tender: { Args: { p_tender_id: string }; Returns: string[] };
      artisan_delete_work_slot: { Args: { p_id: string }; Returns: undefined };
      artisan_dismiss_expense_piece: { Args: { p_piece_id: string }; Returns: string };
      artisan_dismiss_menao_library: { Args: Record<PropertyKey, never>; Returns: undefined };
      artisan_dismiss_tender_version: { Args: { p_tender_id: string }; Returns: undefined };
      artisan_dismiss_transfer: { Args: { p_notice_id: string }; Returns: string };
      artisan_drop_unread_plans: { Args: { p_tender_id: string }; Returns: string[] };
      artisan_expense_inbound_address: { Args: Record<PropertyKey, never>; Returns: string };
      artisan_fix_appointment: {
        Args: { p_date: string; p_request_id: string; p_time: string };
        Returns: string;
      };
      artisan_grade: { Args: Record<PropertyKey, never>; Returns: Json };
      artisan_import_clients: {
        Args: { p_done: boolean; p_file_id: string; p_rows: Json };
        Returns: Json;
      };
      artisan_import_library: {
        Args: { p_kind: string; p_rows: Json; p_update: boolean };
        Returns: Json;
      };
      artisan_import_plan_finishes: {
        Args: { p_finishes: Json; p_tender_id: string };
        Returns: number;
      };
      artisan_import_plan_lines: { Args: { p_lines: Json; p_tender_id: string }; Returns: number };
      artisan_import_plan_notes: {
        Args: { p_idle?: string[]; p_tender_id: string; p_works: Json };
        Returns: number;
      };
      artisan_import_plan_reading: {
        Args: {
          p_counts: Json;
          p_levels?: Json;
          p_pages?: Json;
          p_rooms: Json;
          p_scale?: string;
          p_tender_id: string;
          p_works?: Json;
        };
        Returns: number;
      };
      artisan_import_plan_symbols: {
        Args: {
          p_counts?: Json;
          p_legend?: Json;
          p_page_labels?: Json;
          p_symbols: Json;
          p_tender_id: string;
        };
        Returns: number;
      };
      artisan_import_plan_traces: {
        Args: { p_estimates?: Json; p_tender_id: string; p_traces: Json };
        Returns: number;
      };
      artisan_import_prices: {
        Args: { p_file_id: string; p_kind: string; p_rows: Json; p_update: boolean };
        Returns: Json;
      };
      artisan_import_quote: { Args: { p_file_id: string; p_quote: Json }; Returns: Json };
      artisan_import_tender_lines: {
        Args: { p_lines: Json; p_sheet: Json; p_tender_id: string };
        Returns: number;
      };
      artisan_inbox: {
        Args: Record<PropertyKey, never>;
        Returns: {
          budget: Database["public"]["Enums"]["project_budget"];
          client_first_name: string;
          code_postal: string;
          created_at: string;
          date_mode: Database["public"]["Enums"]["project_date_mode"];
          date_souhaitee: string;
          distance_km: number;
          expires_at: string;
          photo_path: string;
          request_id: string;
          status: Database["public"]["Enums"]["request_status"];
          summary: string;
          trade_code: string;
          trade_label: string;
          urgence: boolean;
          ville_nom: string;
        }[];
      };
      artisan_installments: { Args: Record<PropertyKey, never>; Returns: Json };
      artisan_issue_credit_note: {
        Args: { p_amount_cents: number; p_id: string; p_invoice_id: string; p_reason: string };
        Returns: Json;
      };
      artisan_issue_free_invoice: {
        Args: {
          p_client_id: string;
          p_due_on?: string;
          p_id: string;
          p_lines: Json;
          p_paid?: Json;
          p_title: string;
        };
        Returns: Json;
      };
      artisan_issue_situation: {
        Args: { p_chantier_id: string; p_due_on?: string; p_id: string; p_progress: Json };
        Returns: Json;
      };
      artisan_job_range_preview: {
        Args: { p_max_cents?: number; p_min_cents: number };
        Returns: Json;
      };
      artisan_keep_einvoice_elsewhere: { Args: { p_keep: boolean }; Returns: boolean };
      artisan_lift_retention_reserve: { Args: { p_chantier_id: string }; Returns: string };
      artisan_link_tender_plans: {
        Args: { p_plan_id?: string; p_tender_id: string };
        Returns: undefined;
      };
      artisan_log_call: { Args: { p_request_id: string }; Returns: undefined };
      artisan_mark_badges_seen: { Args: Record<PropertyKey, never>; Returns: undefined };
      artisan_measure_tender_line: {
        Args: { p_detail?: string; p_line_id: string; p_marks?: Json; p_quantity_milli?: number };
        Returns: string;
      };
      artisan_menao_catalogue: { Args: { p_trade_code: string }; Returns: Json };
      artisan_menao_trades: {
        Args: Record<PropertyKey, never>;
        Returns: {
          code: string;
          label: string;
          mine: boolean;
          works: number;
        }[];
      };
      artisan_notify_work_days: { Args: { p_chantier_id: string }; Returns: undefined };
      artisan_on_my_way: { Args: { p_chantier_id: string; p_minutes: number }; Returns: undefined };
      artisan_open_menao_library: { Args: { p_trade_codes: string[] }; Returns: undefined };
      artisan_plan_chat_quota: { Args: Record<PropertyKey, never>; Returns: Json };
      artisan_plan_client_visit: {
        Args: { p_chantier_id: string; p_date: string; p_duration_minutes: number; p_time: string };
        Returns: undefined;
      };
      artisan_plan_reading_quota: { Args: Record<PropertyKey, never>; Returns: Json };
      artisan_plan_work_days: {
        Args: { p_chantier_id: string; p_days: string[]; p_end: string; p_start: string };
        Returns: number;
      };
      artisan_prepare_quote_draft: { Args: { p_request_id: string }; Returns: undefined };
      artisan_previous_lines: {
        Args: { p_query: string };
        Returns: {
          description: string;
          designation: string;
          type: Database["public"]["Enums"]["quote_line_type"];
          unit: Database["public"]["Enums"]["quote_unit"];
          unit_price_ht_cents: number;
          vat_rate_bp: number;
        }[];
      };
      artisan_price_history: {
        Args: Record<PropertyKey, never>;
        Returns: {
          designation: string;
          source: string;
          unit: Database["public"]["Enums"]["quote_unit"];
          unit_price_ht_cents: number;
          used_on: string;
        }[];
      };
      artisan_propose_slots: {
        Args: { p_message?: string; p_request_id: string; p_slots: string[] };
        Returns: string;
      };
      artisan_public_page: { Args: { p_slug: string }; Returns: Json };
      artisan_public_profile: { Args: { p_artisan_id: string }; Returns: Json };
      artisan_public_reviews: {
        Args: { p_artisan_id: string; p_limit?: number };
        Returns: {
          author_name: string;
          comment: string;
          created_at: string;
          experience_on: string;
          replied_at: string;
          reply: string;
          review_id: string;
          score: number;
        }[];
      };
      artisan_quote_link: { Args: { p_quote_id: string }; Returns: string };
      artisan_quote_reminders: {
        Args: Record<PropertyKey, never>;
        Returns: {
          quote_id: string;
          reminded_at: string;
        }[];
      };
      artisan_quotes: {
        Args: Record<PropertyKey, never>;
        Returns: {
          appointment_at: string;
          chantier_id: string;
          client_name: string;
          last_opened_at: string;
          line_count: number;
          numero: string;
          open_count: number;
          quote_id: string;
          sent_at: string;
          status: Database["public"]["Enums"]["quote_status"];
          title: string;
          total_ttc_cents: number;
          updated_at: string;
          version: number;
        }[];
      };
      artisan_raise_prices: {
        Args: { p_rate_bp: number; p_rounding: string; p_supplies: boolean; p_works: boolean };
        Returns: Json;
      };
      artisan_rate_client: {
        Args: {
          p_chantier_id: string;
          p_clarity: number;
          p_comment: string;
          p_payment: number;
          p_welcome: number;
        };
        Returns: string;
      };
      artisan_record_plan_reading: { Args: { p_tender_id: string }; Returns: undefined };
      artisan_record_reception: {
        Args: { p_chantier_id: string; p_received_on: string; p_reserves?: string };
        Returns: Database["public"]["Enums"]["chantier_status"];
      };
      artisan_record_refund: {
        Args: { p_invoice_id: string; p_method: string; p_refunded_on?: string };
        Returns: Json;
      };
      artisan_record_settlement: {
        Args: {
          p_amendment_id?: string;
          p_chantier_id: string;
          p_id: string;
          p_kind: Database["public"]["Enums"]["payment_kind"];
          p_method: string;
          p_received_on: string;
          p_reference?: string;
        };
        Returns: Json;
      };
      artisan_record_team_invite: {
        Args: { p_role: Database["public"]["Enums"]["team_role"]; p_user_id: string };
        Returns: undefined;
      };
      artisan_refuse_einvoice: {
        Args: { p_note: string; p_piece_id: string; p_reason: string };
        Returns: string;
      };
      artisan_remind_quote: { Args: { p_message?: string; p_quote_id: string }; Returns: string };
      artisan_remove_logo: { Args: Record<PropertyKey, never>; Returns: string };
      artisan_remove_plan_room: {
        Args: { p_room_id: string; p_tender_id: string };
        Returns: undefined;
      };
      artisan_remove_tender_document: { Args: { p_document_id: string }; Returns: string };
      artisan_remove_tender_line: { Args: { p_line_id: string }; Returns: undefined };
      artisan_renew_quote: { Args: { p_quote_id: string }; Returns: string };
      artisan_replace_tender_dpgf: {
        Args: {
          p_lines: Json;
          p_sheet: Json;
          p_source_name: string;
          p_source_path: string;
          p_tender_id: string;
          p_version: Json;
        };
        Returns: string;
      };
      artisan_reply_review: { Args: { p_reply: string; p_review_id: string }; Returns: undefined };
      artisan_report_expertise: {
        Args: { p_message: string; p_request_id: string; p_trade_code: string };
        Returns: string;
      };
      artisan_report_fake_client: {
        Args: { p_detail?: string; p_request_id: string };
        Returns: string;
      };
      artisan_report_request: {
        Args: {
          p_detail?: string;
          p_reason: Database["public"]["Enums"]["request_report_reason"];
          p_request_id: string;
        };
        Returns: string;
      };
      artisan_request_detail: { Args: { p_request_id: string }; Returns: Json };
      artisan_reschedule_appointment: {
        Args: { p_chantier_id: string; p_date: string; p_time: string };
        Returns: undefined;
      };
      artisan_resend_quote_email: { Args: { p_quote_id: string }; Returns: undefined };
      artisan_respond_request: {
        Args: {
          p_accept: boolean;
          p_detail?: string;
          p_reason?: Database["public"]["Enums"]["refusal_reason"];
          p_request_id: string;
        };
        Returns: undefined;
      };
      artisan_rotate_expense_inbound_address: { Args: Record<PropertyKey, never>; Returns: string };
      artisan_save_accountant_settings: {
        Args: {
          p_email: string;
          p_enabled: boolean;
          p_include_expenses: boolean;
          p_include_invoices: boolean;
          p_period: Database["public"]["Enums"]["accountant_period"];
        };
        Returns: undefined;
      };
      artisan_save_amendment: {
        Args: {
          p_chantier_id: string;
          p_deposit_percent?: number;
          p_extra_days: number;
          p_id: string;
          p_language?: string;
          p_lines: Json;
          p_payment_mode?: string;
          p_transcript?: string;
        };
        Returns: string;
      };
      artisan_save_appointment_notes: {
        Args: { p_chantier_id: string; p_notes: string };
        Returns: undefined;
      };
      artisan_save_client: { Args: { p_client: Json; p_client_id: string }; Returns: string };
      artisan_save_dictation: {
        Args: { p_chantier_id: string; p_transcript: string };
        Returns: undefined;
      };
      artisan_save_draft_lines: { Args: { p_lines: Json }; Returns: undefined };
      artisan_save_expense: {
        Args: { p_expense: Json; p_expense_id: string; p_lines: Json };
        Returns: string;
      };
      artisan_save_plan_building: {
        Args: { p_building: Json; p_tender_id: string; p_works: Json };
        Returns: number;
      };
      artisan_save_plan_chat: {
        Args: { p_answer: string; p_question: string; p_result?: Json; p_tender_id: string };
        Returns: string;
      };
      artisan_save_plan_finishes: {
        Args: { p_finishes: Json; p_tender_id: string };
        Returns: undefined;
      };
      artisan_save_plan_rooms: {
        Args: { p_counts: Json; p_rooms: Json; p_tender_id: string };
        Returns: undefined;
      };
      artisan_save_plan_symbols: {
        Args: { p_file: number; p_page: number; p_symbols: Json; p_tender_id: string };
        Returns: number;
      };
      artisan_save_plan_works: { Args: { p_tender_id: string; p_works: Json }; Returns: undefined };
      artisan_save_quote_costs: { Args: { p_costs: Json; p_quote_id: string }; Returns: undefined };
      artisan_save_quote_draft: { Args: { p_chantier_id: string; p_lines: Json }; Returns: string };
      artisan_save_quote_template: {
        Args: { p_discount_percent_bp?: number; p_lines: Json; p_name: string; p_note?: string };
        Returns: string;
      };
      artisan_save_tender: {
        Args: { p_lines: Json; p_tender_id: string; p_vat_rate_bp: number };
        Returns: undefined;
      };
      artisan_save_work: {
        Args: { p_components: Json; p_work: Json; p_work_id?: string };
        Returns: string;
      };
      artisan_save_work_slot: {
        Args: {
          p_chantier_id: string;
          p_date: string;
          p_end: string;
          p_id?: string;
          p_start: string;
        };
        Returns: string;
      };
      artisan_seed_library: { Args: Record<PropertyKey, never>; Returns: number };
      artisan_send_amendment: { Args: { p_id: string; p_verified?: boolean }; Returns: Json };
      artisan_send_payment_reminder: {
        Args: { p_chantier_id: string; p_kind: Database["public"]["Enums"]["payment_kind"] };
        Returns: string;
      };
      artisan_send_quote: {
        Args: {
          p_deposit_percent: number;
          p_duration_days: number;
          p_quote_id: string;
          p_save_default?: boolean;
          p_start_date: string;
          p_start_percent?: number;
          p_valid_until?: string;
          p_verified?: boolean;
        };
        Returns: string;
      };
      artisan_set_auto_draft: { Args: { p_on: boolean }; Returns: undefined };
      artisan_set_dictation_language: { Args: { p_language: string }; Returns: undefined };
      artisan_set_ereporting: { Args: { p_by: string }; Returns: Json };
      artisan_set_expense_paid: {
        Args: { p_expense_id: string; p_paid_on: string };
        Returns: boolean;
      };
      artisan_set_iban: { Args: { p_iban: string }; Returns: string };
      artisan_set_installments: { Args: { p_on: boolean }; Returns: Json };
      artisan_set_menao_supply_price: {
        Args: { p_code: string; p_price_cents: number };
        Returns: undefined;
      };
      artisan_set_plan_trades: {
        Args: { p_tender_id: string; p_trades: string[] };
        Returns: undefined;
      };
      artisan_set_quote_presentation: {
        Args: { p_default_vat_bp: number; p_note: string; p_validity_days: number };
        Returns: undefined;
      };
      artisan_set_quote_reminders: {
        Args: { p_before_end: boolean; p_days: number; p_message: string };
        Returns: undefined;
      };
      artisan_set_quote_retention: {
        Args: { p_mode: string; p_percent: number; p_quote_id: string };
        Returns: undefined;
      };
      artisan_set_quote_terms: {
        Args: {
          p_discount_amount_cents: number;
          p_discount_percent_bp: number;
          p_note: string;
          p_quote_id: string;
        };
        Returns: undefined;
      };
      artisan_set_retention_reception: {
        Args: { p_chantier_id: string; p_received_on: string };
        Returns: string;
      };
      artisan_set_tender_options: {
        Args: { p_base: string[]; p_options: string[]; p_tender_id: string };
        Returns: undefined;
      };
      artisan_set_work_prices: { Args: { p_prices: Json }; Returns: undefined };
      artisan_settle_invoice: {
        Args: {
          p_invoice_id: string;
          p_method: string;
          p_received_on: string;
          p_reference?: string;
        };
        Returns: undefined;
      };
      artisan_settle_quote_draft: { Args: { p_request_id: string }; Returns: undefined };
      artisan_showcases: { Args: { p_artisan_id: string }; Returns: Json };
      artisan_signal_reserves_lifted: {
        Args: { p_chantier_id: string; p_message: string };
        Returns: undefined;
      };
      artisan_start_onsite_amendment_signature: {
        Args: { p_amendment_id: string; p_consents: Json; p_email?: string };
        Returns: Json;
      };
      artisan_start_onsite_signature: {
        Args: { p_consents: Json; p_email?: string; p_quote_id: string };
        Returns: Json;
      };
      artisan_start_refund: { Args: { p_invoice_id: string }; Returns: Json };
      artisan_undo_price_raise: { Args: { p_raise_id: string }; Returns: number };
      artisan_update_appointment: {
        Args: { p_chantier_id: string; p_date: string; p_duration_minutes: number; p_time: string };
        Returns: undefined;
      };
      artisan_update_tender: {
        Args: {
          p_client_name?: string;
          p_due_on?: string;
          p_name: string;
          p_status: Database["public"]["Enums"]["tender_status"];
          p_tender_id: string;
        };
        Returns: undefined;
      };
      artisan_validate_expense_piece: {
        Args: { p_chantier_id: string; p_expense: Json; p_lines: Json; p_piece_id: string };
        Returns: string;
      };
      artisans_feminine_trades: { Args: { p_artisan_ids: string[] }; Returns: string[] };
      ask_showcase: { Args: { p: Json }; Returns: string };
      assistant_action_go: { Args: { p_action_id: string; p_text?: string }; Returns: Json };
      assistant_action_hold: { Args: { p_action_id: string }; Returns: Json };
      assistant_ask: {
        Args: { p_appel?: string; p_question: string; p_voix?: boolean };
        Returns: Json;
      };
      assistant_call_answer: { Args: { p_id: string }; Returns: Json };
      assistant_call_decline: { Args: { p_id: string }; Returns: undefined };
      assistant_call_end: { Args: { p_ecrit?: boolean; p_id: string }; Returns: undefined };
      assistant_clear: { Args: Record<PropertyKey, never>; Returns: undefined };
      assistant_continue: { Args: { p_message_id: string; p_passage: number }; Returns: Json };
      assistant_drop_action: { Args: { p_action_id: string }; Returns: undefined };
      assistant_drop_reminder: { Args: { p_id: string }; Returns: undefined };
      assistant_edit_action: { Args: { p_action_id: string; p_text: string }; Returns: undefined };
      assistant_forget: { Args: { p_id: string }; Returns: undefined };
      assistant_forget_all: { Args: Record<PropertyKey, never>; Returns: undefined };
      assistant_habit_claim: {
        Args: { p_limit: number };
        Returns: {
          derniere: string;
          email: string;
          id: string;
          user_id: string;
        }[];
      };
      assistant_habit_context: { Args: { p_id: string; p_user: string }; Returns: Json };
      assistant_habit_finish: {
        Args: {
          p_bilan: string;
          p_echec?: boolean;
          p_id: string;
          p_message: string;
          p_result?: Json;
          p_texte: string;
        };
        Returns: undefined;
      };
      assistant_habit_session: {
        Args: { p_derniere: string; p_id: string; p_session: string };
        Returns: undefined;
      };
      assistant_learn: {
        Args: { p_artisan: string; p_lessons?: string[]; p_notes: Json; p_user: string };
        Returns: number;
      };
      assistant_lessons: { Args: Record<PropertyKey, never>; Returns: Json };
      assistant_mission_done: { Args: { p_message_id: string }; Returns: undefined };
      assistant_preparation_cancel: { Args: { p_id: string }; Returns: undefined };
      assistant_preparation_drop: { Args: { p_id: string }; Returns: undefined };
      assistant_preparation_go: {
        Args: { p_id: string; p_slots?: string[]; p_text?: string };
        Returns: string;
      };
      assistant_preparation_later: { Args: { p_id: string }; Returns: undefined };
      assistant_preparation_sent: { Args: { p_id: string; p_text?: string }; Returns: undefined };
      assistant_prepare_claim: {
        Args: { p_limit: number };
        Returns: {
          geste: string;
          id: string;
        }[];
      };
      assistant_prepare_context: { Args: { p_id: string }; Returns: Json };
      assistant_prepare_finish: {
        Args: { p_failure?: string; p_id: string; p_result: Json };
        Returns: undefined;
      };
      assistant_ready_seen: { Args: { p_action_id: string }; Returns: undefined };
      assistant_run_action: { Args: { p_action_id: string; p_text?: string }; Returns: Json };
      assistant_save_note: {
        Args: { p_id: string; p_sujet?: string; p_texte: string };
        Returns: string;
      };
      assistant_trust_action: { Args: { p_action_id: string }; Returns: Json };
      assistant_trust_later: { Args: { p_geste: string }; Returns: undefined };
      assistant_undo_action: { Args: { p_action_id: string }; Returns: undefined };
      assistant_voice_spend: {
        Args: { p_artisan_id: string; p_seconds: number };
        Returns: undefined;
      };
      assistant_voice_state: { Args: { p_artisan_id: string }; Returns: Json };
      assistant_write_client: { Args: { p_chantier_id: string; p_text: string }; Returns: Json };
      attribute_project_partner: {
        Args: { p_code: string; p_project_id: string };
        Returns: boolean;
      };
      auth_email_exists: { Args: { p_email: string }; Returns: boolean };
      cancel_help: { Args: Record<PropertyKey, never>; Returns: Json };
      chantier_appointment: {
        Args: { p_chantier_id: string };
        Returns: {
          adresse: string;
          artisan_name: string;
          client_name: string;
          code_postal: string;
          kind: string;
          starts_at: string;
          title: string;
          ville_nom: string;
        }[];
      };
      chantier_assistant: { Args: { p_chantier_id: string }; Returns: Json };
      chantier_decennale_attestation: {
        Args: { p_chantier_id: string };
        Returns: {
          mime_type: string;
          storage_path: string;
        }[];
      };
      chantier_instructions: { Args: { p_chantier_id: string }; Returns: Json };
      chantier_messages: {
        Args: { p_before?: string; p_chantier_id: string; p_limit?: number };
        Returns: {
          author_name: string;
          body: string;
          chosen_slot: string;
          created_at: string;
          duration_seconds: number;
          hidden: boolean;
          kind: Database["public"]["Enums"]["message_kind"];
          message_id: string;
          mine: boolean;
          read_at: string;
          slot_state: string;
          slots: string[];
          storage_path: string;
        }[];
      };
      chantier_money_summary: { Args: { p_chantier_id: string }; Returns: Json };
      chantier_question_forward: { Args: { p_id: string }; Returns: undefined };
      chantier_question_save: {
        Args: { p_chantier_id: string; p_question: string; p_reponse: string; p_user: string };
        Returns: string;
      };
      chantier_question_start: { Args: { p_chantier_id: string }; Returns: string };
      chantier_team: { Args: { p_chantier_id: string }; Returns: Json };
      chantier_update_authors: { Args: { p_chantier_id: string }; Returns: Json };
      choose_conversation_slot: {
        Args: { p_message_id: string; p_slot: string };
        Returns: undefined;
      };
      choose_welcome_gift: {
        Args: {
          p_adresse_code_postal: string;
          p_adresse_commune: string;
          p_adresse_ligne: string;
          p_item: string;
          p_recipient: string;
          p_size: string;
        };
        Returns: undefined;
      };
      claim_launch_alerts: {
        Args: { p_limit?: number };
        Returns: {
          email: string;
          first_name: string;
          id: string;
          path: string;
          platform: Database["public"]["Enums"]["push_platform"];
          push_token: string;
          summary: string;
          trade_label: string;
          ville_nom: string;
        }[];
      };
      claim_message_pushes: {
        Args: { p_limit?: number };
        Returns: {
          apercu: string;
          auteur: string;
          chantier_id: string;
          destinataire: string;
          id: string;
          kind: Database["public"]["Enums"]["message_kind"];
          titre: string;
          tokens: string[];
        }[];
      };
      claim_notifications: {
        Args: { p_limit?: number };
        Returns: {
          data: Json;
          email: string;
          first_name: string;
          id: string;
          type: Database["public"]["Enums"]["notification_type"];
          user_id: string;
        }[];
      };
      claim_project: { Args: { p_token: string }; Returns: string };
      claim_push_notifications: {
        Args: { p_limit?: number };
        Returns: {
          data: Json;
          id: string;
          tokens: string[];
          type: Database["public"]["Enums"]["notification_type"];
          web: Json;
        }[];
      };
      claim_secretary_reminders: {
        Args: { p_limit?: number };
        Returns: {
          entreprise: string;
          id: string;
          lieu: string;
          ligne: string;
          phone: string;
          rendez_vous: string;
        }[];
      };
      claim_sms_notifications: {
        Args: { p_limit?: number };
        Returns: {
          data: Json;
          id: string;
          phone: string;
          type: Database["public"]["Enums"]["notification_type"];
        }[];
      };
      clear_external_busy: { Args: Record<PropertyKey, never>; Returns: undefined };
      clear_test_attestations: { Args: Record<PropertyKey, never>; Returns: undefined };
      client_amendment_document: {
        Args: { p_amendment_id: string; p_token: string };
        Returns: Json;
      };
      client_amendments: { Args: { p_token: string }; Returns: Json };
      client_announce_transfer: { Args: { p_token: string }; Returns: string };
      client_chantier_money_summary: { Args: { p_token: string }; Returns: Json };
      client_invoice_document: { Args: { p_invoice_id: string; p_token: string }; Returns: Json };
      client_link_payment: { Args: { p_token: string }; Returns: Json };
      client_link_receipt: { Args: { p_ref: string; p_token: string }; Returns: Json };
      client_quote_document: { Args: { p_token: string }; Returns: Json };
      client_quote_opened: { Args: { p_token: string }; Returns: undefined };
      client_quote_view: { Args: { p_token: string }; Returns: Json };
      client_ratings_visible: { Args: Record<PropertyKey, never>; Returns: boolean };
      client_refuse_amendment: { Args: { p_id: string; p_token: string }; Returns: undefined };
      client_refuse_quote: {
        Args: {
          p_comment?: string;
          p_reason: Database["public"]["Enums"]["quote_refusal_reason"];
          p_token: string;
        };
        Returns: undefined;
      };
      client_report_retention_reserve: {
        Args: { p_text: string; p_token: string };
        Returns: string;
      };
      client_reputation: {
        Args: { p_request_id: string };
        Returns: {
          clarity: number;
          payment: number;
          ratings: number;
          welcome: number;
        }[];
      };
      client_request_quote_revision: {
        Args: { p_message: string; p_token: string };
        Returns: string;
      };
      client_start_amendment_signature: {
        Args: { p_amendment_id: string; p_consents: Json; p_email?: string; p_token: string };
        Returns: Json;
      };
      client_start_link_payment: { Args: { p_token: string }; Returns: Json };
      client_start_signature: {
        Args: { p_consents: Json; p_email?: string; p_token: string };
        Returns: Json;
      };
      coach_release_voice: {
        Args: { p_seconds: number; p_usage: string; p_user: string };
        Returns: undefined;
      };
      coach_reserve: { Args: { p_tool: string; p_units: number; p_user: string }; Returns: Json };
      coach_save_weekly_tips: {
        Args: { p_commercial: string; p_stats: Json; p_tips: Json; p_week: string };
        Returns: undefined;
      };
      coach_weekly_inputs: {
        Args: { p_week: string };
        Returns: {
          commercial_id: string;
          first_name: string;
          reports: Json;
          stats: Json;
          user_id: string;
        }[];
      };
      commercial_add_report: {
        Args: {
          p_id: string;
          p_interest: string;
          p_next_action_at?: string;
          p_next_action_label?: string;
          p_objections: string[];
          p_status: Database["public"]["Enums"]["prospect_status"];
          p_summary: string;
        };
        Returns: string;
      };
      commercial_add_task: {
        Args: {
          p_action?: string;
          p_artisan?: string;
          p_detail?: string;
          p_due_on: string;
          p_prospect?: string;
          p_source?: string;
          p_title: string;
        };
        Returns: string;
      };
      commercial_agenda: { Args: { p_from: string; p_to: string }; Returns: Json };
      commercial_announcements: {
        Args: Record<PropertyKey, never>;
        Returns: {
          author_name: string;
          body: string;
          id: string;
          important: boolean;
          link_label: string;
          link_url: string;
          published_at: string;
          read: boolean;
          title: string;
        }[];
      };
      commercial_artisan: { Args: { p_id: string }; Returns: Json };
      commercial_artisan_alerts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          artisan_id: string;
          at: string;
          entreprise: string;
          first_name: string;
          kind: string;
          phone: string;
          prepared_id: string;
          steps: string[];
          subject: string;
        }[];
      };
      commercial_ask_word: { Args: { p_artisan: string }; Returns: string };
      commercial_bonus_rates: {
        Args: Record<PropertyKey, never>;
        Returns: {
          prime_abonnement_centimes: number;
          prime_abonnement_entreprise_centimes: number;
          prime_abonnement_premium_centimes: number;
          prime_validation_centimes: number;
        }[];
      };
      commercial_bonuses_list: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_cents: number;
          artisan: string;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["commercial_bonus_kind"];
          paid_at: string;
          status: Database["public"]["Enums"]["commercial_bonus_status"];
          validate_after: string;
          validated_at: string;
        }[];
      };
      commercial_booklet: { Args: { p_token: string }; Returns: Json };
      commercial_booklet_opened: { Args: { p_token: string }; Returns: undefined };
      commercial_cancel_appointment: { Args: { p_id: string }; Returns: undefined };
      commercial_cancel_entry: {
        Args: { p_cancel?: boolean; p_id: string; p_source: string };
        Returns: undefined;
      };
      commercial_card: { Args: { p_code: string }; Returns: Json };
      commercial_claim_hot_contact: { Args: { p_id: string }; Returns: undefined };
      commercial_contact_outcome: {
        Args: {
          p_next_action_at?: string;
          p_outcome: Database["public"]["Enums"]["tour_outcome"];
          p_prospect: string;
        };
        Returns: undefined;
      };
      commercial_copilot_context: { Args: { p_id: string }; Returns: Json };
      commercial_coverage: {
        Args: Record<PropertyKey, never>;
        Returns: {
          artisans: number;
          postal_code: string;
          trade: string;
        }[];
      };
      commercial_current_challenge: { Args: Record<PropertyKey, never>; Returns: Json };
      commercial_day: {
        Args: Record<PropertyKey, never>;
        Returns: {
          commune: string;
          id: string;
          kind: string;
          next_action_at: string;
          nom: string;
          phone: string;
          status: Database["public"]["Enums"]["prospect_status"];
        }[];
      };
      commercial_delete_prepared_signup: { Args: { p_id: string }; Returns: undefined };
      commercial_demo_open: { Args: { p_key: string }; Returns: boolean };
      commercial_do_not_contact: { Args: { p_id: string }; Returns: undefined };
      commercial_end_tour: { Args: { p_tour: string }; Returns: undefined };
      commercial_entry_outcome: {
        Args: {
          p_id: string;
          p_next_action_at?: string;
          p_outcome: Database["public"]["Enums"]["tour_outcome"];
          p_source: string;
        };
        Returns: undefined;
      };
      commercial_follow_counts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          nombre: number;
          status: Database["public"]["Enums"]["prospect_status"];
        }[];
      };
      commercial_follow_prospect: { Args: { p_id: string }; Returns: undefined };
      commercial_gains: { Args: Record<PropertyKey, never>; Returns: Json };
      commercial_guestbook: { Args: Record<PropertyKey, never>; Returns: Json };
      commercial_guestbook_seen: { Args: Record<PropertyKey, never>; Returns: undefined };
      commercial_hide_word: { Args: { p_id: string }; Returns: undefined };
      commercial_hot_contacts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          city: string;
          claimed_at: string;
          company: string;
          first_name: string;
          free_at: string;
          id: string;
          in_sector: boolean;
          offered_at: string;
          phone: string;
          source: string;
          state: string;
          steps: string[];
          trade: string;
        }[];
      };
      commercial_issue_invoice: { Args: { p_statement: string }; Returns: string };
      commercial_keep_found_phone: {
        Args: { p_phone: string; p_prospect: string; p_source: string };
        Returns: undefined;
      };
      commercial_launch_tour: { Args: { p_tour: string }; Returns: undefined };
      commercial_mark_badge_seen: { Args: Record<PropertyKey, never>; Returns: undefined };
      commercial_mark_celebrated: { Args: { p_id: string }; Returns: undefined };
      commercial_mark_home_screen: { Args: Record<PropertyKey, never>; Returns: undefined };
      commercial_move_entry: {
        Args: { p_id: string; p_source: string; p_starts_at: string };
        Returns: undefined;
      };
      commercial_my_artisans: {
        Args: Record<PropertyKey, never>;
        Returns: {
          attention: string;
          commune: string;
          first_paid_at: string;
          id: string;
          metier: string;
          nom: string;
          plan_code: string;
          signed_up_at: string;
          status: Database["public"]["Enums"]["artisan_status"];
          sub_status: string;
          trial_end: string;
          visible: boolean;
        }[];
      };
      commercial_next_celebration: { Args: Record<PropertyKey, never>; Returns: Json };
      commercial_onboarding_state: { Args: Record<PropertyKey, never>; Returns: Json };
      commercial_pace: { Args: Record<PropertyKey, never>; Returns: Json };
      commercial_phones: {
        Args: { p_prospects?: string[] };
        Returns: {
          id: string;
          phone: string;
        }[];
      };
      commercial_plan_tour: {
        Args: {
          p_distance_m: number;
          p_duree: string;
          p_metiers: string[];
          p_planned_at: string;
          p_prospects: string[];
        };
        Returns: string;
      };
      commercial_prepare_signup: {
        Args: {
          p_company_name: string;
          p_draft: Json;
          p_email: string;
          p_first_name: string;
          p_last_name: string;
          p_phone: string;
          p_siret: string;
        };
        Returns: string;
      };
      commercial_prepared_signups: {
        Args: Record<PropertyKey, never>;
        Returns: {
          artisan_status: Database["public"]["Enums"]["artisan_status"];
          company_name: string;
          converted_at: string;
          created_at: string;
          expires_at: string;
          first_name: string;
          id: string;
          key: string;
          manque: string[];
          opened_at: string;
          phone: string;
          siret: string;
        }[];
      };
      commercial_prospect: {
        Args: { p_id: string };
        Returns: {
          adresse: string;
          ape_code: string;
          code_postal: string;
          commune: string;
          date_creation: string;
          denomination: string;
          enseigne: string;
          est_siege: boolean;
          followed_by_other: boolean;
          id: string;
          lat: number;
          lon: number;
          mine: boolean;
          nature_juridique: string;
          next_action_at: string;
          nom: string;
          notes: string;
          phone: string;
          rge: boolean;
          siret: string;
          stage: string;
          status: Database["public"]["Enums"]["prospect_status"];
          suivi_par: string;
          tranche_effectif: string;
        }[];
      };
      commercial_prospect_demand: {
        Args: { p_days?: number; p_id: string; p_radius_km?: number; p_trade_codes: string[] };
        Returns: number;
      };
      commercial_prospect_map: {
        Args: {
          p_ape?: string[];
          p_east?: number;
          p_filter?: string;
          p_north?: number;
          p_search?: string;
          p_south?: number;
          p_west?: number;
        };
        Returns: Json;
      };
      commercial_prospects: {
        Args: {
          p_ape?: string[];
          p_filter?: string;
          p_lat?: number;
          p_limit?: number;
          p_lng?: number;
          p_offset?: number;
          p_search?: string;
        };
        Returns: {
          ape_code: string;
          code_postal: string;
          commune: string;
          followed_by_other: boolean;
          id: string;
          lat: number;
          lon: number;
          mine: boolean;
          next_action_at: string;
          nom: string;
          rge: boolean;
          stage: string;
          status: Database["public"]["Enums"]["prospect_status"];
          suivi_par: string;
          total: number;
        }[];
      };
      commercial_read_announcement: { Args: { p_id: string }; Returns: undefined };
      commercial_release_hot_contact: { Args: { p_id: string }; Returns: undefined };
      commercial_release_prospect: { Args: { p_id: string }; Returns: undefined };
      commercial_results: { Args: Record<PropertyKey, never>; Returns: Json };
      commercial_save_billing: {
        Args: {
          p_address: string;
          p_iban: string;
          p_invoice_prefix: string;
          p_legal_name: string;
          p_next_number: number;
          p_siret: string;
          p_vat_mode: string;
          p_vat_number: string;
        };
        Returns: undefined;
      };
      commercial_save_brief: { Args: { p_content: Json; p_id: string }; Returns: string };
      commercial_save_event: {
        Args: {
          p_artisan?: string;
          p_kind: string;
          p_minutes: number;
          p_note?: string;
          p_place?: string;
          p_prospect?: string;
          p_starts_at: string;
          p_title?: string;
        };
        Returns: string;
      };
      commercial_save_formation: {
        Args: { p_module: string; p_score: number };
        Returns: undefined;
      };
      commercial_save_rsac: { Args: { p_greffe?: string; p_numero: string }; Returns: undefined };
      commercial_save_training: {
        Args: { p_persona: string; p_score: number; p_turns: number };
        Returns: string;
      };
      commercial_scorecard: { Args: Record<PropertyKey, never>; Returns: Json };
      commercial_search: { Args: { p_q: string }; Returns: Json };
      commercial_send_booklet: {
        Args: {
          p_artisan?: string;
          p_channel: string;
          p_company: string;
          p_contact?: string;
          p_prospect?: string;
          p_remind_on?: string;
          p_trade?: string;
        };
        Returns: string;
      };
      commercial_snooze_alert: { Args: { p_subject: string }; Returns: undefined };
      commercial_start_tour: {
        Args: { p_distance_m: number; p_duree: string; p_metiers: string[]; p_prospects: string[] };
        Returns: string;
      };
      commercial_statement: { Args: { p_id: string }; Returns: Json };
      commercial_statements_list: {
        Args: Record<PropertyKey, never>;
        Returns: {
          id: string;
          invoice_issued_at: string;
          invoice_mode: string;
          invoice_number: string;
          issued_at: string;
          paid_at: string;
          period_end: string;
          period_start: string;
          total_cents: number;
          total_ttc_cents: number;
        }[];
      };
      commercial_tips_feedback: { Args: { p_useful: boolean }; Returns: undefined };
      commercial_todo: { Args: Record<PropertyKey, never>; Returns: Json };
      commercial_todo_done: { Args: { p_done: boolean; p_subject: string }; Returns: undefined };
      commercial_tour: { Args: { p_id: string }; Returns: Json };
      commercial_tour_candidates: {
        Args: { p_ape: string[]; p_lat: number; p_lng: number; p_radius_m?: number };
        Returns: {
          adresse: string;
          ape_code: string;
          commune: string;
          date_creation: string;
          distance_m: number;
          id: string;
          lat: number;
          lng: number;
          mine: boolean;
          nom: string;
          rge: boolean;
          tranche_effectif: string;
        }[];
      };
      commercial_tour_outcome: {
        Args: {
          p_next_action_at?: string;
          p_outcome: Database["public"]["Enums"]["tour_outcome"];
          p_prospect: string;
          p_tour: string;
        };
        Returns: undefined;
      };
      commercial_tour_starts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          code_postal: string;
          commune: string;
          lat: number;
          lng: number;
          prospects: number;
        }[];
      };
      commercial_update_prospect: {
        Args: {
          p_id: string;
          p_next_action_at?: string;
          p_notes?: string;
          p_phone?: string;
          p_status: Database["public"]["Enums"]["prospect_status"];
        };
        Returns: undefined;
      };
      commercial_week_review: { Args: Record<PropertyKey, never>; Returns: Json };
      commercial_word_request: { Args: { p_token: string }; Returns: Json };
      commercial_write_word: {
        Args: { p_body: string; p_consent: boolean; p_token: string };
        Returns: undefined;
      };
      complete_artisan_oauth_signup: {
        Args: {
          p_first_name: string;
          p_last_name: string;
          p_legal: Json;
          p_marketing_opt_in: boolean;
          p_phone: string;
          p_signup: Json;
          p_siret: string;
        };
        Returns: undefined;
      };
      complete_message_push: {
        Args: { p_id: string; p_retry: boolean; p_sent: boolean };
        Returns: undefined;
      };
      complete_notification: {
        Args: { p_error?: string; p_id: string; p_retry?: boolean; p_sent: boolean };
        Returns: undefined;
      };
      complete_oauth_signup: {
        Args: {
          p_first_name: string;
          p_last_name: string;
          p_legal: Json;
          p_marketing_opt_in: boolean;
          p_phone: string;
        };
        Returns: undefined;
      };
      complete_push_notification: {
        Args: { p_id: string; p_retry: boolean; p_sent: boolean };
        Returns: undefined;
      };
      complete_secretary_reminder: { Args: { p_id: string; p_sent: boolean }; Returns: undefined };
      connect_known_payments: {
        Args: { p_artisan_id: string; p_intents?: string[] };
        Returns: {
          chantier_id: string;
          client: string;
          montant: number;
          paye_le: string;
          payment_intent: string;
          titre: string;
          tranche: string;
        }[];
      };
      consume_rate_limit: {
        Args: { p_key: string; p_max: number; p_window_seconds: number };
        Returns: boolean;
      };
      conversation_block_state: {
        Args: { p_chantier_id: string };
        Returns: {
          blocked: boolean;
          blocked_by_me: boolean;
          can_block: boolean;
        }[];
      };
      create_project_transfer: { Args: { p_project_id: string }; Returns: string };
      delete_artisan_absence: { Args: { p_id: string }; Returns: undefined };
      delete_artisan_blocked_slot: { Args: { p_id: string }; Returns: undefined };
      delete_letter: { Args: { p_id: string }; Returns: undefined };
      delete_my_note: { Args: { p_id: string }; Returns: undefined };
      delete_my_note_photo: { Args: { p_photo_id: string }; Returns: undefined };
      delete_team_instruction: { Args: { p_id: string }; Returns: undefined };
      disable_artisan_calendar_feed: { Args: Record<PropertyKey, never>; Returns: undefined };
      einvoice_cash_items: {
        Args: { p_artisan_id: string };
        Returns: {
          invoice_id: string;
          paid_on: string;
          platform_invoice_id: number;
          vat_breakdown: Json;
        }[];
      };
      einvoice_outbox: {
        Args: { p_artisan_id: string; p_limit?: number; p_since: string };
        Returns: {
          attempts: number;
          document: Json;
          invoice_id: string;
          last_error: string;
          pdf_path: string;
        }[];
      };
      ereporting_items: {
        Args: { p_artisan_id: string; p_from: string; p_limit?: number; p_payments: boolean };
        Returns: {
          amount_cents: number;
          category: string;
          external_id: string;
          invoice_id: string;
          kind: string;
          lines: Json;
          report_date: string;
          sign: number;
        }[];
      };
      expense_inbound_target: {
        Args: { p_local_part: string };
        Returns: {
          artisan_id: string;
          owner_id: string;
        }[];
      };
      expense_ticket_artisan: {
        Args: { p_chantier_id: string; p_user_id: string };
        Returns: string;
      };
      fill_test_onboarding: { Args: { p_steps: string[] }; Returns: undefined };
      forget_push_tokens: { Args: { p_tokens: string[] }; Returns: undefined };
      forget_web_push: { Args: { p_endpoints: string[] }; Returns: undefined };
      free_month_candidates: {
        Args: { p_stripe_subscription_id: string };
        Returns: {
          grant_id: string;
          stripe_subscription_id: string;
        }[];
      };
      grade_scale: { Args: Record<PropertyKey, never>; Returns: Json };
      grant_starter_month: {
        Args: { p_now?: string; p_stripe_subscription_id: string };
        Returns: boolean;
      };
      hide_space_examples: { Args: Record<PropertyKey, never>; Returns: undefined };
      installments_open_for_quote: { Args: { p_quote_id: string }; Returns: boolean };
      invite_artisan: {
        Args: {
          p_city: string;
          p_company: string;
          p_contact_name: string;
          p_email: string;
          p_message: string;
          p_phone: string;
          p_trade_code: string;
        };
        Returns: string;
      };
      invoice_document: { Args: { p_invoice_id: string }; Returns: Json };
      launch_alerts_sent: { Args: { p_ids: string[] }; Returns: undefined };
      launch_offer: { Args: Record<PropertyKey, never>; Returns: Json };
      launch_set_task_status: {
        Args: { p_statut: Database["public"]["Enums"]["launch_task_status"]; p_task: string };
        Returns: undefined;
      };
      lead_announce: { Args: { p_body: string; p_title: string }; Returns: string };
      lead_bravo: { Args: { p_body: string; p_commercial: string }; Returns: string };
      lead_propose: {
        Args: { p_commercial: string; p_detail?: string; p_title: string };
        Returns: string;
      };
      lead_team: { Args: Record<PropertyKey, never>; Returns: Json };
      leave_quote_point: { Args: { p_key: string; p_quote_id: string }; Returns: undefined };
      letter_document: { Args: { p_letter_id: string }; Returns: Json };
      mark_conversation_read: { Args: { p_chantier_id: string }; Returns: number };
      mark_free_month_applied: {
        Args: { p_grant_id: string; p_stripe_subscription_id: string };
        Returns: undefined;
      };
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: number };
      match_artisans: {
        Args: { p_limit?: number; p_project_id: string };
        Returns: {
          artisan_id: string;
          available_from: string;
          available_now: boolean;
          avatar_path: string;
          display_name: string;
          distance_km: number;
          experience_years: number;
          hors_zone: boolean;
          menao_score: number;
          specialties: Json;
          verified: boolean;
          zone_city: string;
          zone_communes: string[];
          zone_mode: Database["public"]["Enums"]["zone_mode"];
          zone_radius_km: number;
        }[];
      };
      menao_add_received_invoice: {
        Args: {
          p_columns: Json;
          p_format: string;
          p_id: string;
          p_original_mime: string;
          p_original_path: string;
          p_pdf_path: string;
          p_platform_invoice_id: string;
          p_record: Json;
        };
        Returns: string;
      };
      menao_catalogue_for: { Args: { p_trade_codes: string[] }; Returns: Json };
      menao_einvoice_cash_items: {
        Args: Record<PropertyKey, never>;
        Returns: {
          id: string;
          paid_on: string;
          platform_invoice_id: number;
          vat_breakdown: Json;
        }[];
      };
      menao_einvoice_outbox: {
        Args: { p_limit?: number };
        Returns: {
          attempts: number;
          buyer: Json;
          buyer_directory: string;
          credited: Json;
          id: string;
          kind: string;
          last_error: string;
          snapshot: Json;
          stripe_id: string;
        }[];
      };
      menao_invoice_upsert: { Args: { p_snapshot: Json }; Returns: string };
      my_ai_agents: { Args: Record<PropertyKey, never>; Returns: Json };
      my_artisan_base_point: {
        Args: Record<PropertyKey, never>;
        Returns: {
          lat: number;
          lon: number;
        }[];
      };
      my_assistant_board: { Args: Record<PropertyKey, never>; Returns: Json };
      my_assistant_call: { Args: Record<PropertyKey, never>; Returns: Json };
      my_assistant_context: { Args: Record<PropertyKey, never>; Returns: Json };
      my_assistant_habits: { Args: Record<PropertyKey, never>; Returns: Json };
      my_assistant_ready: { Args: { p_call?: string }; Returns: Json };
      my_assistant_thread: { Args: { p_before?: string; p_limit?: number }; Returns: Json };
      my_cash_facts: { Args: Record<PropertyKey, never>; Returns: Json };
      my_chantier_messages: {
        Args: Record<PropertyKey, never>;
        Returns: {
          author_id: string;
          body: string;
          chantier_id: string;
          created_at: string;
          hidden_at: string;
          id: string;
          kind: Database["public"]["Enums"]["message_kind"];
          read_at: string;
          storage_path: string;
        }[];
      };
      my_charter_score: {
        Args: Record<PropertyKey, never>;
        Returns: {
          anciennete: number;
          chantiers_termines: number;
          delai72h: number;
          notes: number;
          planning: number;
          planning_updated_at: string;
          reactivite: number;
          score: number;
        }[];
      };
      my_client_reminders: { Args: Record<PropertyKey, never>; Returns: Json };
      my_commercial_signups: {
        Args: Record<PropertyKey, never>;
        Returns: {
          manque: string[];
          raison_sociale: string;
          signed_up_at: string;
          status: Database["public"]["Enums"]["artisan_status"];
        }[];
      };
      my_conversations: {
        Args: Record<PropertyKey, never>;
        Returns: {
          blocked_by_me: boolean;
          chantier_id: string;
          closed: boolean;
          last_at: string;
          last_body: string;
          last_hidden: boolean;
          last_kind: Database["public"]["Enums"]["message_kind"];
          last_mine: boolean;
          other_avatar_path: string;
          other_name: string;
          title: string;
          unread: number;
        }[];
      };
      my_einvoice_connection: { Args: Record<PropertyKey, never>; Returns: Json };
      my_fill_facts: { Args: Record<PropertyKey, never>; Returns: Json };
      my_help: { Args: Record<PropertyKey, never>; Returns: Json };
      my_invoice_ereporting: { Args: Record<PropertyKey, never>; Returns: Json };
      my_launch_plan: { Args: Record<PropertyKey, never>; Returns: Json };
      my_letters: { Args: Record<PropertyKey, never>; Returns: Json };
      my_menao_score: { Args: Record<PropertyKey, never>; Returns: Json };
      my_message_templates: { Args: Record<PropertyKey, never>; Returns: Json };
      my_money_overview: { Args: { p_now?: string }; Returns: Json };
      my_notes: { Args: { p_chantier_id?: string; p_client_id?: string }; Returns: Json };
      my_notifications: {
        Args: { p_before?: string; p_before_id?: string; p_limit?: number };
        Returns: {
          created_at: string;
          data: Json;
          notification_id: string;
          read_at: string;
          type: Database["public"]["Enums"]["notification_type"];
        }[];
      };
      my_payout_alerts: { Args: Record<PropertyKey, never>; Returns: boolean };
      my_plan_usage: { Args: Record<PropertyKey, never>; Returns: Json };
      my_public_profile: { Args: Record<PropertyKey, never>; Returns: Json };
      my_recap_preferences: { Args: Record<PropertyKey, never>; Returns: Json };
      my_referral: { Args: Record<PropertyKey, never>; Returns: Json };
      my_referrals: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          etape: string;
          id: string;
          nom: string;
        }[];
      };
      my_request_reports: {
        Args: { p_limit?: number };
        Returns: {
          auto: boolean;
          client_first_name: string;
          created_at: string;
          decided_at: string;
          id: string;
          reason: Database["public"]["Enums"]["request_report_reason"];
          request_id: string;
          status: Database["public"]["Enums"]["request_report_status"];
          titre: string;
        }[];
      };
      my_response_stats: {
        Args: Record<PropertyKey, never>;
        Returns: {
          minutes: number;
          responses: number;
        }[];
      };
      my_review_facts: { Args: { p_chantier_id?: string }; Returns: Json };
      my_secretary_callers: {
        Args: { p_phones: string[] };
        Returns: {
          chantier_id: string;
          client_id: string;
          name: string;
          phone: string;
          status: Database["public"]["Enums"]["chantier_status"];
          title: string;
        }[];
      };
      my_secretary_line: { Args: Record<PropertyKey, never>; Returns: Json };
      my_secretary_week: {
        Args: Record<PropertyKey, never>;
        Returns: {
          appels: number;
          demarchages: number;
          rendez_vous: number;
        }[];
      };
      my_sessions: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          current: boolean;
          id: string;
          last_active_at: string;
          user_agent: string;
        }[];
      };
      my_signup_advisor: {
        Args: Record<PropertyKey, never>;
        Returns: {
          email: string;
          nom: string;
        }[];
      };
      my_software: { Args: Record<PropertyKey, never>; Returns: Json };
      my_supplier_lines: { Args: Record<PropertyKey, never>; Returns: Json };
      my_team: { Args: Record<PropertyKey, never>; Returns: Json };
      my_team_context: { Args: Record<PropertyKey, never>; Returns: Json };
      my_team_days: { Args: { p_days?: number; p_from?: string }; Returns: Json };
      my_trial_summary: { Args: Record<PropertyKey, never>; Returns: Json };
      my_unread_messages: { Args: Record<PropertyKey, never>; Returns: number };
      my_unread_notifications: { Args: Record<PropertyKey, never>; Returns: number };
      my_voice_topups: { Args: Record<PropertyKey, never>; Returns: Json };
      my_weather: { Args: { p_chantier_id?: string }; Returns: Json };
      my_weather_threats: { Args: Record<PropertyKey, never>; Returns: Json };
      my_welcome_gift: { Args: Record<PropertyKey, never>; Returns: Json };
      my_zone_demand: { Args: Record<PropertyKey, never>; Returns: Json };
      notify_expense_email: {
        Args: { p_artisan_id: string; p_count: number; p_email_id: string; p_suppliers: string[] };
        Returns: boolean;
      };
      notify_expense_email_refusal: {
        Args: { p_artisan_id: string; p_email_id: string; p_reasons: Json };
        Returns: boolean;
      };
      notify_received_einvoices: {
        Args: {
          p_artisan_id: string;
          p_count: number;
          p_suppliers: string[];
          p_total_cents: number;
        };
        Returns: boolean;
      };
      particulier_announce_transfer: { Args: { p_chantier_id: string }; Returns: string };
      particulier_cancel_chantier: {
        Args: {
          p_chantier_id: string;
          p_comment?: string;
          p_reason: Database["public"]["Enums"]["client_cancel_reason"];
        };
        Returns: undefined;
      };
      particulier_cancel_request: {
        Args: {
          p_comment?: string;
          p_reason: Database["public"]["Enums"]["client_cancel_reason"];
          p_request_id: string;
        };
        Returns: undefined;
      };
      particulier_chantiers: {
        Args: { p_chantier_id?: string };
        Returns: {
          adresse: string;
          appointment_at: string;
          artisan_avatar_path: string;
          artisan_id: string;
          artisan_name: string;
          artisan_phone: string;
          balance_cents: number;
          balance_status: Database["public"]["Enums"]["payment_status"];
          chantier_id: string;
          closed_at: string;
          code_postal: string;
          created_at: string;
          deposit_cents: number;
          deposit_status: Database["public"]["Enums"]["payment_status"];
          description: string;
          finished_at: string;
          photo_path: string;
          project_id: string;
          quote_id: string;
          quote_status: Database["public"]["Enums"]["quote_status"];
          quote_total_ttc_cents: number;
          received_at: string;
          start_at: string;
          start_payment_cents: number;
          start_payment_status: Database["public"]["Enums"]["payment_status"];
          status: Database["public"]["Enums"]["chantier_status"];
          title: string;
          trade_label: string;
          ville_nom: string;
        }[];
      };
      particulier_choose_slot: { Args: { p_proposal_id: string; p_slot: string }; Returns: string };
      particulier_confirm_reserves_lifted: { Args: { p_chantier_id: string }; Returns: undefined };
      particulier_logement_projects: {
        Args: Record<PropertyKey, never>;
        Returns: {
          logement_id: string;
          project_id: string;
        }[];
      };
      particulier_pay_view: { Args: { p_chantier_id: string }; Returns: Json };
      particulier_quote_opened: { Args: { p_quote_id: string }; Returns: undefined };
      particulier_refuse_amendment: { Args: { p_id: string }; Returns: undefined };
      particulier_refuse_quote: {
        Args: {
          p_comment?: string;
          p_quote_id: string;
          p_reason: Database["public"]["Enums"]["quote_refusal_reason"];
        };
        Returns: undefined;
      };
      particulier_report_retention_reserve: {
        Args: { p_chantier_id: string; p_text: string };
        Returns: string;
      };
      particulier_request_quote_revision: {
        Args: { p_message: string; p_quote_id: string };
        Returns: string;
      };
      particulier_requests: {
        Args: Record<PropertyKey, never>;
        Returns: {
          appointment_at: string;
          artisan_avatar_path: string;
          artisan_email: string;
          artisan_id: string;
          artisan_name: string;
          artisan_phone: string;
          chantier_id: string;
          chantier_start_at: string;
          chantier_status: Database["public"]["Enums"]["chantier_status"];
          created_at: string;
          expires_at: string;
          project_id: string;
          refusal_reason: Database["public"]["Enums"]["refusal_reason"];
          request_id: string;
          status: Database["public"]["Enums"]["request_status"];
          summary: string;
          trade_label: string;
          ville_nom: string;
        }[];
      };
      particulier_response_bands: {
        Args: { p_request_ids: string[] };
        Returns: {
          request_id: string;
          tranche: string;
        }[];
      };
      particulier_slot_proposals: {
        Args: Record<PropertyKey, never>;
        Returns: {
          artisan_name: string;
          message: string;
          project_id: string;
          proposal_id: string;
          request_id: string;
          slots: string[];
        }[];
      };
      particulier_start_amendment_deposit: { Args: { p_amendment_id: string }; Returns: Json };
      particulier_start_amendment_signature: {
        Args: { p_amendment_id: string; p_consents: Json };
        Returns: Json;
      };
      particulier_start_balance: { Args: { p_chantier_id: string }; Returns: Json };
      particulier_start_demarrage: { Args: { p_chantier_id: string }; Returns: Json };
      particulier_start_deposit: { Args: { p_quote_id: string }; Returns: Json };
      particulier_start_reception: {
        Args: { p_chantier_id: string; p_consents: Json; p_reserves: string };
        Returns: Json;
      };
      particulier_start_retention: { Args: { p_chantier_id: string }; Returns: Json };
      particulier_start_signature: {
        Args: { p_consents: Json; p_quote_id: string };
        Returns: Json;
      };
      particulier_submit_review: {
        Args: {
          p_chantier_id: string;
          p_cleanliness: number;
          p_comment: string;
          p_communication: number;
          p_delays: number;
          p_quality: number;
          p_value: Database["public"]["Enums"]["value_for_money"];
        };
        Returns: string;
      };
      partner_dashboard: { Args: { p_token: string }; Returns: Json };
      partner_page: { Args: { p_code: string }; Returns: Json };
      partner_recommendation_options: {
        Args: { p_request_id: string };
        Returns: {
          artisan_id: string;
          display_name: string;
          project_id: string;
          recommended: boolean;
          same_project: boolean;
          trade_label: string;
        }[];
      };
      phone_verification_start: { Args: { p_phone: string; p_user: string }; Returns: string };
      pin_my_note: { Args: { p_epinglee: boolean; p_id: string }; Returns: undefined };
      prepared_signup_forget: { Args: { p_key: string }; Returns: undefined };
      prepared_signup_open: { Args: { p_key: string }; Returns: Json };
      pro_space_context: {
        Args: { p_charter_version: string; p_engagement_version: string };
        Returns: Json;
      };
      propose_conversation_slots: {
        Args: { p_body?: string; p_chantier_id: string; p_slots: string[] };
        Returns: string;
      };
      public_artisan_pages: {
        Args: Record<PropertyKey, never>;
        Returns: {
          artisan_id: string;
          indexable: boolean;
          slug: string;
          updated_at: string;
        }[];
      };
      public_artisans_for_commune: {
        Args: { p_code_insee: string; p_limit?: number; p_trade_code: string };
        Returns: {
          artisan_id: string;
          available_from: string;
          available_now: boolean;
          avatar_path: string;
          display_name: string;
          experience_years: number;
          specialties: Json;
          verified: boolean;
          zone_city: string;
          zone_communes: string[];
          zone_mode: Database["public"]["Enums"]["zone_mode"];
          zone_radius_km: number;
        }[];
      };
      public_artisans_for_trade: {
        Args: { p_limit?: number; p_trade_code: string };
        Returns: {
          artisan_id: string;
          available_from: string;
          available_now: boolean;
          avatar_path: string;
          code_insee: string;
          display_name: string;
          experience_years: number;
          feminine: boolean;
          specialties: Json;
          verified: boolean;
          zone_city: string;
          zone_communes: string[];
          zone_mode: Database["public"]["Enums"]["zone_mode"];
          zone_radius_km: number;
        }[];
      };
      public_stats: { Args: Record<PropertyKey, never>; Returns: Json };
      quote_document: { Args: { p_quote_id: string }; Returns: Json };
      quote_draft_claim: {
        Args: { p_limit: number };
        Returns: {
          artisan_id: string;
          request_id: string;
        }[];
      };
      quote_draft_finish: {
        Args: {
          p_checks: Json;
          p_duration_ms: number;
          p_failure: string;
          p_lines: Json;
          p_photos: number;
          p_request_id: string;
        };
        Returns: undefined;
      };
      quote_note_claim: { Args: { p_quote_id: string }; Returns: boolean };
      quote_review_context: { Args: { p_artisan_id: string; p_quote_id: string }; Returns: Json };
      reception_document: { Args: { p_reception_id: string }; Returns: Json };
      reception_status: { Args: Record<PropertyKey, never>; Returns: Json };
      recommend_partner: {
        Args: { p_partner_id: string; p_project_id: string; p_request_id: string };
        Returns: string;
      };
      record_ad_sync: {
        Args: {
          p_erreur?: string;
          p_jours?: Json;
          p_liens?: Json;
          p_non_reliees?: Json;
          p_regie: string;
          p_statut: string;
        };
        Returns: Json;
      };
      record_amendment_signature: {
        Args: {
          p_proof_path: string;
          p_request_id: string;
          p_signed_at: string;
          p_signed_pdf_path: string;
        };
        Returns: string;
      };
      record_chantier_photo: {
        Args: { p_chantier_id: string; p_storage_path: string; p_user_id: string };
        Returns: string;
      };
      record_invoice_payment: {
        Args: {
          p_amount_cents: number;
          p_invoice_id: string;
          p_payment_intent_id: string;
          p_session_id: string;
          p_status: Database["public"]["Enums"]["payment_status"];
          p_stripe_account_id: string;
        };
        Returns: string;
      };
      record_message_attachment: {
        Args: {
          p_chantier_id: string;
          p_kind: Database["public"]["Enums"]["message_kind"];
          p_storage_path: string;
          p_user_id: string;
        };
        Returns: string;
      };
      record_message_voice: {
        Args: {
          p_chantier_id: string;
          p_duration_seconds: number;
          p_storage_path: string;
          p_user_id: string;
        };
        Returns: string;
      };
      record_note_photo: {
        Args: { p_note_id: string; p_storage_path: string; p_user_id: string };
        Returns: string;
      };
      record_payment: {
        Args: {
          p_amendment_id?: string;
          p_amount_cents: number;
          p_kind: Database["public"]["Enums"]["payment_kind"];
          p_payment_intent_id: string;
          p_quote_id: string;
          p_session_id: string;
          p_status: Database["public"]["Enums"]["payment_status"];
          p_stripe_account_id: string;
        };
        Returns: string;
      };
      record_payout_alert: {
        Args: {
          p_amount_cents: number;
          p_arrival: string;
          p_last4?: string;
          p_moment: string;
          p_payout_id: string;
          p_refusal?: string;
          p_stripe_account_id: string;
        };
        Returns: string;
      };
      record_quote_signature: {
        Args: {
          p_proof_path: string;
          p_request_id: string;
          p_signed_at: string;
          p_signed_pdf_path: string;
        };
        Returns: string;
      };
      record_reception_photo: {
        Args: { p_chantier_id: string; p_phase: string; p_storage_path: string; p_user_id: string };
        Returns: string;
      };
      record_reception_signature: {
        Args: {
          p_proof_path: string;
          p_request_id: string;
          p_signed_at: string;
          p_signed_pdf_path: string;
        };
        Returns: string;
      };
      record_refund: { Args: { p_invoice_id: string; p_refunds: Json }; Returns: string };
      record_registry_check: {
        Args: { p_artisan_id: string; p_document?: Json; p_outcome: string };
        Returns: Json;
      };
      record_rge_qualifications: { Args: { p_artisan_id: string; p_rows: Json }; Returns: number };
      record_sirene_result: {
        Args: { p_artisan_id: string; p_result: Json; p_siret: string };
        Returns: undefined;
      };
      record_stripe_refund: {
        Args: {
          p_amount_cents: number;
          p_payment_intent_id: string;
          p_refund_id: string;
          p_stripe_account_id: string;
        };
        Returns: string;
      };
      record_subscription_contract_signature: {
        Args: {
          p_contract_id: string;
          p_proof_path: string;
          p_signed_at: string;
          p_signed_pdf_path: string;
        };
        Returns: string;
      };
      record_subscription_payment: { Args: { p_stripe_subscription_id: string }; Returns: boolean };
      record_ticket_photo: {
        Args: { p_storage_path: string; p_ticket_id: string; p_user_id: string };
        Returns: string;
      };
      record_visit_photo: {
        Args: { p_chantier_id: string; p_storage_path: string; p_user_id: string };
        Returns: string;
      };
      record_webhook_failure: { Args: { p_error: string; p_event_id: string }; Returns: undefined };
      recruitment_book_meeting: {
        Args: { p_meeting: string; p_token: string };
        Returns: {
          duration_minutes: number;
          starts_at: string;
        }[];
      };
      recruitment_candidate: {
        Args: { p_token: string };
        Returns: {
          email: string;
          first_name: string;
          meeting_duration: number;
          meeting_id: string;
          meeting_starts_at: string;
          stage: string;
        }[];
      };
      recruitment_open_meetings: {
        Args: Record<PropertyKey, never>;
        Returns: {
          duration_minutes: number;
          id: string;
          remaining: number;
          starts_at: string;
        }[];
      };
      recruitment_request_callback: { Args: { p_token: string }; Returns: undefined };
      register_push_token: {
        Args: { p_platform: Database["public"]["Enums"]["push_platform"]; p_token: string };
        Returns: undefined;
      };
      register_web_push: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string };
        Returns: undefined;
      };
      remove_assistant_habit: { Args: { p_id: string }; Returns: undefined };
      remove_team_member: { Args: { p_user_id: string }; Returns: Json };
      renew_artisan_calendar_feed: { Args: Record<PropertyKey, never>; Returns: string };
      replace_external_busy: {
        Args: { p_from: string; p_slots: Json; p_to: string };
        Returns: number;
      };
      report_chantier_problem: {
        Args: {
          p_category: Database["public"]["Enums"]["dispute_category"];
          p_chantier_id: string;
          p_description: string;
        };
        Returns: string;
      };
      report_message: { Args: { p_message_id: string; p_reason: string }; Returns: string };
      report_review: { Args: { p_reason: string; p_review_id: string }; Returns: string };
      request_account_deletion: { Args: { p_message?: string }; Returns: string };
      request_help: {
        Args: { p_at?: string; p_channel: string; p_phone?: string; p_step?: string };
        Returns: Json;
      };
      request_photos_in_conversation: {
        Args: { p_body: string; p_chantier_id: string };
        Returns: string;
      };
      request_pro_callback: {
        Args: {
          p_city?: string;
          p_email: string;
          p_first_name: string;
          p_phone: string;
          p_trade?: string;
        };
        Returns: undefined;
      };
      request_software_jobs: { Args: { p_on?: boolean }; Returns: undefined };
      requests_opening: { Args: Record<PropertyKey, never>; Returns: Json };
      restart_signup: { Args: { p_email: string; p_password: string }; Returns: undefined };
      revoke_my_session: { Args: { p_session_id: string }; Returns: undefined };
      rge_refresh_candidates: {
        Args: { p_limit?: number };
        Returns: {
          artisan_id: string;
          siret: string;
        }[];
      };
      save_artisan_blocked_slot: {
        Args: {
          p_date: string;
          p_end: string;
          p_id?: string;
          p_label?: string;
          p_place?: string;
          p_repeat_until?: string;
          p_start: string;
        };
        Returns: string;
      };
      save_assistant_habit: {
        Args: {
          p_consigne: string;
          p_heure: number;
          p_id: string;
          p_modele?: string;
          p_rythme: Json;
          p_titre: string;
        };
        Returns: Json;
      };
      save_assistant_voice: { Args: { p_voice: string }; Returns: undefined };
      save_client_reminder_settings: {
        Args: { p_acompte: boolean; p_avis: boolean; p_demarrage: boolean; p_rdv: boolean };
        Returns: undefined;
      };
      save_letter: { Args: { p_letter: Json }; Returns: string };
      save_message_templates: { Args: { p_templates: Json }; Returns: undefined };
      save_my_cash: { Args: { p_balance_cents: number; p_costs?: Json }; Returns: undefined };
      save_my_note: {
        Args: { p_chantier_id?: string; p_client_id?: string; p_id?: string; p_texte: string };
        Returns: string;
      };
      save_project_criteria: {
        Args: {
          p_adresse: string;
          p_budget?: Database["public"]["Enums"]["project_budget"];
          p_code_postal: string;
          p_date_mode: Database["public"]["Enums"]["project_date_mode"];
          p_date_souhaitee: string;
          p_lat: number;
          p_lieu_type: Database["public"]["Enums"]["project_lieu_type"];
          p_lon: number;
          p_project_id: string;
          p_room_codes: string[];
          p_surface: Database["public"]["Enums"]["project_surface"];
          p_trade_code: string;
          p_ville_code_insee: string;
          p_ville_lat: number;
          p_ville_lon: number;
          p_ville_nom: string;
          p_work_type_codes: string[];
        };
        Returns: undefined;
      };
      save_quote_review: {
        Args: { p_empreinte: string; p_points: Json; p_quote: string };
        Returns: undefined;
      };
      save_secretary_settings: {
        Args: {
          p_announce_closed?: boolean;
          p_can_book: boolean;
          p_display_name: string;
          p_greeting?: string;
          p_instructions: string;
          p_screen_spam?: boolean;
          p_sms_caller?: boolean;
          p_spoken_name?: string;
          p_transfer_night?: boolean;
          p_transfer_urgent?: boolean;
          p_urgent_phone?: string;
          p_visit_minutes: number;
          p_voice?: string;
        };
        Returns: undefined;
      };
      save_software_subscription: {
        Args: {
          p_artisan_id: string;
          p_cancel_at_period_end: boolean;
          p_option_keys: string[];
          p_period_end: string;
          p_status: string;
          p_subscription_id: string;
        };
        Returns: boolean;
      };
      save_team_instruction: {
        Args: { p_body: string; p_chantier_id?: string; p_due_on: string; p_user_id: string };
        Returns: string;
      };
      save_vat_settings: {
        Args: {
          p_capital_cents?: number;
          p_debits: boolean;
          p_immatriculation?: string;
          p_regime: string;
        };
        Returns: Json;
      };
      search_my_messages: {
        Args: { p_limit?: number; p_query: string };
        Returns: {
          body: string;
          chantier_id: string;
          created_at: string;
          kind: Database["public"]["Enums"]["message_kind"];
          message_id: string;
          mine: boolean;
          other_name: string;
          title: string;
        }[];
      };
      secretary_attach_call: {
        Args: { p_call_id: string; p_chantier_id?: string; p_client_id: string };
        Returns: undefined;
      };
      secretary_book_call: {
        Args: {
          p_call_id: string;
          p_date: string;
          p_minutes: number;
          p_place?: string;
          p_time: string;
        };
        Returns: string;
      };
      secretary_call_done: { Args: { p_done: boolean; p_id: string }; Returns: undefined };
      secretary_call_relay: { Args: { p_call_id: string }; Returns: Json };
      secretary_line_disconnect: { Args: Record<PropertyKey, never>; Returns: undefined };
      secretary_line_setup: { Args: { p_line: string; p_mode: string }; Returns: string };
      secretary_message_done: { Args: { p_done: boolean; p_id: string }; Returns: undefined };
      secretary_remove_client: { Args: { p_call_id: string }; Returns: undefined };
      secretary_set_notice: { Args: { p_notice: string; p_until?: string }; Returns: undefined };
      secretary_set_paused: { Args: { p_paused: boolean }; Returns: undefined };
      send_chantier_requests: {
        Args: {
          p_callback_from: string;
          p_callback_mode: Database["public"]["Enums"]["callback_mode"];
          p_callback_to: string;
          p_message: string;
          p_phone: string;
          p_project_id: string;
          p_selections: Json;
        };
        Returns: number;
      };
      send_contact_message: {
        Args: { p_email: string; p_message: string; p_subject: string };
        Returns: undefined;
      };
      send_internal_note: { Args: { p_body: string; p_chantier_id: string }; Returns: string };
      send_message: { Args: { p_body: string; p_chantier_id: string }; Returns: string };
      send_project_requests: {
        Args: {
          p_artisan_ids: string[];
          p_callback_from: string;
          p_callback_mode: Database["public"]["Enums"]["callback_mode"];
          p_callback_to: string;
          p_message: string;
          p_phone: string;
          p_project_id: string;
        };
        Returns: number;
      };
      send_project_to_menao: {
        Args: { p_contact_email: string; p_message: string; p_project_id: string };
        Returns: string;
      };
      set_artisan_availability: {
        Args: { p_available_from: string; p_paused: boolean };
        Returns: undefined;
      };
      set_artisan_available_from: { Args: { p_date?: string }; Returns: undefined };
      set_artisan_budget_minimum: { Args: { p_budget: string }; Returns: undefined };
      set_artisan_diploma: { Args: { p_diplome: string }; Returns: undefined };
      set_artisan_hours: { Args: { p_hours: Json }; Returns: undefined };
      set_artisan_job_range: {
        Args: { p_max_cents?: number; p_min_cents: number };
        Returns: undefined;
      };
      set_artisan_paused: { Args: { p_paused: boolean }; Returns: undefined };
      set_artisan_trade_display: {
        Args: { p_feminine: boolean; p_main_trade: string };
        Returns: undefined;
      };
      set_artisan_trades: {
        Args: { p_experience_years: number; p_trade_codes: string[]; p_work_type_codes: string[] };
        Returns: undefined;
      };
      set_artisan_zone: {
        Args: {
          p_base_code_insee?: string;
          p_base_label?: string;
          p_communes?: Json;
          p_lat?: number;
          p_lon?: number;
          p_mode: Database["public"]["Enums"]["zone_mode"];
          p_radius_km?: number;
          p_territoires?: string[];
        };
        Returns: undefined;
      };
      set_assistant_clients: { Args: { p_ouvert: boolean }; Returns: undefined };
      set_assistant_delay: { Args: { p_minutes: number }; Returns: undefined };
      set_assistant_habit: { Args: { p_actif: boolean; p_id: string }; Returns: Json };
      set_assistant_points: {
        Args: {
          p_heure: number;
          p_matin: boolean;
          p_matin_appel: boolean;
          p_soir: boolean;
          p_soir_a: number;
          p_soir_appel: boolean;
        };
        Returns: undefined;
      };
      set_assistant_settings: {
        Args: { p_apprendre: boolean; p_heure: number; p_matin: boolean; p_soir: boolean };
        Returns: undefined;
      };
      set_assistant_trust: { Args: { p_geste: string; p_seule: boolean }; Returns: undefined };
      set_chantier_team: {
        Args: { p_chantier_id: string; p_user_ids: string[] };
        Returns: undefined;
      };
      set_conversation_block: {
        Args: { p_blocked: boolean; p_chantier_id: string };
        Returns: undefined;
      };
      set_decennale_non_soumis: { Args: { p_value: boolean }; Returns: undefined };
      set_expense_email_piece_reading: {
        Args: { p_piece_id: string; p_reading: Json };
        Returns: boolean;
      };
      set_instruction_done: {
        Args: { p_done: boolean; p_id: string; p_note?: string };
        Returns: undefined;
      };
      set_lot_start: {
        Args: {
          p_date: string;
          p_date_mode: Database["public"]["Enums"]["project_date_mode"];
          p_project_id: string;
          p_trade_code: string;
        };
        Returns: undefined;
      };
      set_notification_preferences: {
        Args: { p_activite: boolean; p_rappels: boolean };
        Returns: undefined;
      };
      set_payment_defaults: {
        Args: { p_deposit_percent: number; p_start_percent: number };
        Returns: undefined;
      };
      set_payment_reminders_auto: { Args: { p_enabled: boolean }; Returns: undefined };
      set_payout_alerts: { Args: { p_enabled: boolean }; Returns: undefined };
      set_project_lot_trades: {
        Args: { p_project_id: string; p_trade_codes: string[] };
        Returns: undefined;
      };
      set_project_urgency: {
        Args: { p_project_id: string; p_urgent: boolean };
        Returns: undefined;
      };
      set_push_preference: { Args: { p_on: boolean; p_type: string }; Returns: undefined };
      set_recap_preferences: {
        Args: { p_heure: number; p_semaine: boolean; p_soir: boolean };
        Returns: undefined;
      };
      set_team_member_active: {
        Args: { p_active: boolean; p_user_id: string };
        Returns: undefined;
      };
      set_team_member_chantiers: {
        Args: { p_chantier_ids: string[]; p_user_id: string };
        Returns: undefined;
      };
      set_team_member_role: {
        Args: { p_role: Database["public"]["Enums"]["team_role"]; p_user_id: string };
        Returns: undefined;
      };
      settle_voice_quote_drafts: { Args: { p_chantier_id: string }; Returns: undefined };
      showcase_published: {
        Args: { p_after: string; p_before: string; p_id: string };
        Returns: boolean;
      };
      showcase_to_publish: { Args: { p_id: string; p_user: string }; Returns: Json };
      showcase_withdraw: { Args: { p_id: string; p_user: string }; Returns: string[] };
      siret_registered: { Args: { p_siret: string }; Returns: boolean };
      situation_by_line: { Args: Record<PropertyKey, never>; Returns: boolean };
      skip_artisan_blocked_slot_day: { Args: { p_day: string; p_id: string }; Returns: undefined };
      software_can_subscribe: { Args: { p_artisan_id: string }; Returns: string };
      software_offer: { Args: Record<PropertyKey, never>; Returns: Json };
      staff_decide_request_report: {
        Args: { p_confirm: boolean; p_note?: string; p_report_id: string };
        Returns: undefined;
      };
      staff_invite_state: {
        Args: { p_email: string };
        Returns: {
          confirme: boolean;
          etat: string;
          user_id: string;
        }[];
      };
      staff_mark_ticket_junk: {
        Args: { p_junk?: boolean; p_ticket_id: string };
        Returns: undefined;
      };
      staff_project_selection: {
        Args: { p_project_id: string };
        Returns: {
          artisan_id: string;
          available_now: boolean;
          display_name: string;
          distance_km: number;
          hors_zone: boolean;
        }[];
      };
      staff_request_report: { Args: { p_ticket_id: string }; Returns: Json };
      staff_review_held_requests: {
        Args: { p_project_id: string; p_reason?: string; p_release: boolean };
        Returns: number;
      };
      staff_send_selection: {
        Args: { p_artisan_ids: string[]; p_project_id: string };
        Returns: undefined;
      };
      staff_set_ticket_status: {
        Args: { p_status: Database["public"]["Enums"]["ticket_status"]; p_ticket_id: string };
        Returns: undefined;
      };
      staff_take_ticket: { Args: { p_take?: boolean; p_ticket_id: string }; Returns: undefined };
      staff_ticket_counts: { Args: { p_query?: string }; Returns: Json };
      staff_tickets: {
        Args: { p_filter?: string; p_limit?: number; p_offset?: number; p_query?: string };
        Returns: {
          chantier_title: string;
          contact_email: string;
          created_at: string;
          declarant: string;
          due_at: string;
          handled_by: string;
          handler: string;
          notes: number;
          status: string;
          subject: string;
          ticket_id: string;
          total: number;
          type: string;
        }[];
      };
      submit_artisan_onboarding: { Args: Record<PropertyKey, never>; Returns: undefined };
      subscribe_area_alert: {
        Args: { p_commune: string; p_departement: string; p_email: string };
        Returns: undefined;
      };
      subscribe_launch_alert: {
        Args: {
          p_email?: string;
          p_email_consent?: boolean;
          p_platform?: Database["public"]["Enums"]["push_platform"];
          p_project_id?: string;
          p_push_token?: string;
        };
        Returns: undefined;
      };
      subscription_trial_start_candidates: {
        Args: { p_limit?: number };
        Returns: {
          artisan_id: string;
          stripe_subscription_id: string;
          subscription_id: string;
        }[];
      };
      team_call_list: { Args: Record<PropertyKey, never>; Returns: Json };
      team_help_action: {
        Args: {
          p_action: string;
          p_artisan?: string;
          p_at?: string;
          p_request?: string;
          p_ticket?: string;
        };
        Returns: undefined;
      };
      team_member_chantiers: { Args: { p_user_id: string }; Returns: Json };
      team_take_task: {
        Args: { p_id: string; p_kind: string; p_take?: boolean };
        Returns: undefined;
      };
      team_task_count: { Args: Record<PropertyKey, never>; Returns: number };
      team_tasks: { Args: Record<PropertyKey, never>; Returns: Json };
      tender_document: { Args: { p_tender_id: string }; Returns: Json };
      transition_chantier: {
        Args: {
          p_chantier_id: string;
          p_details?: Json;
          p_event: Database["public"]["Enums"]["chantier_event"];
        };
        Returns: Database["public"]["Enums"]["chantier_status"];
      };
      unregister_push_token: { Args: { p_token: string }; Returns: undefined };
      unregister_web_push: { Args: { p_endpoint: string }; Returns: undefined };
      validate_project_criteria: { Args: { p_project_id: string }; Returns: undefined };
      verify_phone_code: { Args: { p_code: string; p_phone: string }; Returns: string };
      visit_call_answer: {
        Args: { p_answer: string; p_id: string; p_note?: string };
        Returns: boolean;
      };
      visit_call_finish: {
        Args: { p_id: string; p_seconds?: number; p_status: string };
        Returns: undefined;
      };
      visit_call_refuse: { Args: { p_id: string }; Returns: undefined };
      visit_call_start: {
        Args: { p_appointment_id: string; p_artisan_id: string; p_now?: string; p_user_id: string };
        Returns: Json;
      };
      visit_confirmation: { Args: { p_code: string }; Returns: Json };
      voice_artisan_agents: { Args: { p_artisan_id: string }; Returns: Json };
      voice_book_commercial_appointment: {
        Args: {
          p_address?: string;
          p_city: string;
          p_commercial_id: string;
          p_email: string;
          p_first_name: string;
          p_kind: string;
          p_phone: string;
          p_postcode?: string;
          p_reason: string;
          p_starts_at: string;
          p_trade?: string;
        };
        Returns: string;
      };
      voice_commercial_busy: {
        Args: { p_commercial_id: string; p_from: string; p_to: string };
        Returns: string[];
      };
      voice_commercial_for_postcode: {
        Args: { p_postcode: string };
        Returns: {
          commercial_id: string;
          prenom: string;
        }[];
      };
      voice_credit_topup: {
        Args: {
          p_amount_ht_cents: number;
          p_artisan_id: string;
          p_offer_code: string;
          p_stripe_session_id: string;
        };
        Returns: string;
      };
      voice_dossier_for_email: { Args: { p_email: string }; Returns: Json };
      voice_keep_for_opening: {
        Args: {
          p_email: string;
          p_first_name: string;
          p_phone: string;
          p_phone_verified: boolean;
          p_project_id: string;
        };
        Returns: undefined;
      };
      voice_prepare_work_request: {
        Args: { p_email: string; p_first_name: string; p_phone: string; p_project_id: string };
        Returns: string;
      };
      voice_quote_context: { Args: { p_artisan_id: string; p_chantier_id: string }; Returns: Json };
      voice_quote_save_draft: {
        Args: { p_artisan_id: string; p_call_id: string; p_chantier_id: string; p_lines: Json };
        Returns: string;
      };
      voice_quote_usual_prices: {
        Args: { p_artisan_id: string; p_query: string };
        Returns: {
          designation: string;
          unit: Database["public"]["Enums"]["quote_unit"];
          unit_price_ht_cents: number;
          vat_rate_bp: number;
        }[];
      };
      voice_record_usage: {
        Args: { p_agent: string; p_artisan_id: string; p_call_id: string; p_seconds: number };
        Returns: Json;
      };
      voice_request_callback: {
        Args: {
          p_city?: string;
          p_email: string;
          p_first_name: string;
          p_moment?: string;
          p_phone: string;
          p_reason: string;
          p_trade?: string;
        };
        Returns: string;
      };
      voice_requests_for_email: { Args: { p_email: string }; Returns: Json };
      voice_secretary_agenda: {
        Args: { p_artisan_id: string; p_from: string; p_to: string };
        Returns: Json;
      };
      voice_secretary_call_report: {
        Args: {
          p_artisan_id: string;
          p_call_id: string;
          p_caller_name?: string;
          p_caller_phone?: string;
          p_caller_phone_captured?: boolean;
          p_channel: string;
          p_city?: string;
          p_details?: Json;
          p_duration_s?: number;
          p_outcome?: string;
          p_started_at?: string;
          p_summary?: string;
          p_transcript?: Json;
        };
        Returns: string;
      };
      voice_secretary_caller: { Args: { p_artisan_id: string; p_caller: string }; Returns: Json };
      voice_secretary_cancel: {
        Args: { p_artisan_id: string; p_call_id: string; p_caller: string };
        Returns: Json;
      };
      voice_secretary_context: { Args: { p_artisan_id: string }; Returns: Json };
      voice_secretary_line_check: { Args: { p_artisan_id: string }; Returns: Json };
      voice_secretary_missed: {
        Args: { p_artisan_id: string; p_call_id: string; p_caller: string; p_status: string };
        Returns: string;
      };
      voice_secretary_move: {
        Args: { p_artisan_id: string; p_call_id: string; p_caller: string; p_starts_at: string };
        Returns: Json;
      };
      voice_secretary_record: {
        Args: {
          p_address?: string;
          p_artisan_id: string;
          p_call_id: string;
          p_caller_name: string;
          p_caller_phone: string;
          p_caller_phone_captured?: boolean;
          p_channel?: string;
          p_city?: string;
          p_kind: string;
          p_reason: string;
          p_starts_at?: string;
          p_urgent?: boolean;
        };
        Returns: string;
      };
      voice_secretary_resolve: {
        Args: { p_called: string; p_caller?: string; p_forwarded: string };
        Returns: Json;
      };
      voice_secretary_screen: {
        Args: { p_artisan_id: string; p_call_id: string; p_channel?: string };
        Returns: boolean;
      };
      voice_secretary_sms_claim: {
        Args: { p_artisan_id: string; p_call_id: string; p_kind: string; p_recipient: string };
        Returns: boolean;
      };
      voice_secretary_sms_done: {
        Args: { p_call_id: string; p_recipient: string; p_sent: boolean };
        Returns: undefined;
      };
      voice_secretary_transfer_finish: {
        Args: { p_call_id: string; p_connected: boolean };
        Returns: Json;
      };
      voice_secretary_transfer_launch: {
        Args: { p_artisan_id: string; p_call_id: string };
        Returns: Json;
      };
      voice_secretary_transfer_prepare: {
        Args: {
          p_artisan_id: string;
          p_brief: string;
          p_call_id: string;
          p_caller: string;
          p_sms_text: string;
        };
        Returns: Json;
      };
      voice_work_request_preview: {
        Args: { p_token: string };
        Returns: {
          email: string;
          first_name: string;
          phone: string;
          project_id: string;
          summary: string;
          trade_label: string;
          ville_nom: string;
        }[];
      };
      weather_done: { Args: Record<PropertyKey, never>; Returns: number };
      weather_store: { Args: { p_days: Json; p_station: string }; Returns: undefined };
      weather_wanted: { Args: Record<PropertyKey, never>; Returns: Json };
    };
    Enums: {
      accountant_export_kind: "automatique" | "manuel";
      accountant_export_status: "envoye" | "echec";
      accountant_period: "mensuel" | "trimestriel";
      acquisition_channel:
        "terrain" | "meta" | "google" | "flyer" | "salon" | "presse" | "radio" | "autre";
      amendment_direction: "plus" | "moins";
      amendment_payment_mode: "solde" | "acompte";
      amendment_status: "brouillon" | "envoye" | "signe" | "refuse" | "annule";
      app_role:
        | "particulier"
        | "artisan"
        | "artisan_en_attente"
        | "admin"
        | "support"
        | "commercial"
        | "verification"
        | "responsable_commercial"
        | "marketing"
        | "comptabilite";
      appointment_status: "planifie" | "annule" | "effectue";
      artisan_invitation_status: "envoyee" | "inscrit";
      artisan_report_kind: "client_injoignable" | "client_absent" | "fausse_demande";
      artisan_status: "brouillon" | "en_verification" | "valide" | "refuse" | "suspendu" | "radie";
      callback_mode: "des_que_possible" | "plage";
      certification_type:
        | "rge"
        | "qualifelec"
        | "qualibat"
        | "qualipac"
        | "qualipv"
        | "qualisol"
        | "qualibois"
        | "autre";
      chantier_event:
        | "rdv_fixe"
        | "devis_envoye"
        | "revision_demandee"
        | "devis_refuse"
        | "devis_signe"
        | "acompte_paye"
        | "date_confirmee"
        | "demarrage"
        | "fin_declaree"
        | "pv_sans_reserves"
        | "pv_avec_reserves"
        | "reserves_levees"
        | "solde_paye"
        | "litige_ouvert"
        | "litige_resolu"
        | "litige_annule"
        | "annulation"
        | "renouvellement_devis"
        | "demarrage_paye"
        | "chantier_client"
        | "avenant_envoye"
        | "avenant_signe"
        | "avenant_refuse"
        | "avenant_annule"
        | "visite_annulee";
      chantier_status:
        | "demande_envoyee"
        | "rdv_planifie"
        | "devis_envoye"
        | "devis_en_revision"
        | "devis_refuse"
        | "devis_signe"
        | "acompte_paye"
        | "planifie"
        | "en_cours"
        | "travaux_termines"
        | "reserves_a_lever"
        | "receptionne"
        | "cloture"
        | "en_litige"
        | "annule";
      chantier_update_kind: "message" | "photo";
      client_cancel_reason: "plus_besoin" | "autre_artisan" | "delai" | "budget" | "autre";
      commercial_bonus_kind: "validation" | "abonnement";
      commercial_bonus_status: "en_attente" | "validee" | "annulee" | "payee";
      commercial_status: "actif" | "suspendu";
      diplome_metier:
        "cap" | "bep" | "bac_pro" | "bp" | "bts" | "brevet_maitrise" | "titre_pro" | "autre";
      dispute_category: "retard" | "malfacon" | "comportement" | "paiement" | "autre";
      document_status: "en_attente" | "valide" | "refuse" | "remplace";
      document_type: "kbis" | "decennale" | "rc_pro" | "identite" | "urssaf";
      expense_category:
        | "materiaux"
        | "outillage"
        | "location"
        | "sous_traitance"
        | "carburant"
        | "autre"
        | "abonnements";
      expense_kind: "facture" | "ticket" | "avoir";
      expense_origin: "manuelle" | "facture_electronique" | "lecture_ia";
      expense_piece_source: "depot_groupe" | "ticket" | "email" | "facture_electronique";
      free_month_reason: "parrainage" | "demarrage";
      free_month_status: "a_appliquer" | "applique";
      invoice_kind:
        "acompte" | "demarrage" | "solde" | "libre" | "avoir" | "situation" | "acompte_avenant";
      launch_member_kind: "associe" | "commercial" | "validation" | "autre";
      launch_phase: "preparation" | "pre_ouverture" | "lancement" | "essais" | "apres";
      launch_task_status: "a_faire" | "en_cours" | "fait";
      legal_document: "cgu" | "confidentialite" | "cgv_artisan";
      message_kind:
        "texte" | "photo" | "fichier" | "vocal" | "creneaux" | "demande_photos" | "note";
      message_push_status: "a_envoyer" | "en_cours" | "envoyee" | "echec" | "ignoree";
      notification_channel: "email" | "sms" | "push";
      notification_status: "a_envoyer" | "en_cours" | "envoyee" | "echec" | "ignoree";
      notification_type:
        | "nouvelle_demande"
        | "rdv_fixe"
        | "rdv_modifie"
        | "rdv_rappel"
        | "chantier_annule"
        | "devis_recu"
        | "devis_refuse"
        | "devis_modification"
        | "devis_signe"
        | "acompte_paye"
        | "chantier_planifie"
        | "demarrage_modifie"
        | "travaux_termines"
        | "chantier_nouveautes"
        | "pv_signe"
        | "reserves_emises"
        | "levee_signalee"
        | "levee_confirmee"
        | "levee_relance"
        | "solde_paye"
        | "avis_recu"
        | "avis_relance"
        | "nouveaux_messages"
        | "litige_ouvert"
        | "litige_clos"
        | "reponse_support"
        | "dossier_valide"
        | "dossier_refuse"
        | "dossier_complement"
        | "document_refuse"
        | "document_a_renouveler"
        | "document_a_renouveler_equipe"
        | "compte_suspendu"
        | "compte_reactive"
        | "demande_annulee"
        | "acces_suspendu"
        | "acces_retabli"
        | "equipe_nouveau_ticket"
        | "equipe_dossier_a_verifier"
        | "equipe_ticket_en_retard"
        | "acompte_relance"
        | "badge_debloque"
        | "niveau_atteint"
        | "planning_relance"
        | "inscription_relance"
        | "compte_radie"
        | "reponse_contact"
        | "demande_relance"
        | "demande_sans_reponse"
        | "abonnement_impaye"
        | "parrainage_suggestion"
        | "mois_offert"
        | "recommandation_partenaire"
        | "demande_envoyee"
        | "dossier_envoye"
        | "devis_relance"
        | "devis_expire"
        | "avis_reponse"
        | "demarrage_rappel"
        | "filleul_valide"
        | "activation_relance"
        | "finalisation_relance"
        | "creneaux_proposes"
        | "creneau_choisi"
        | "rdv_commercial"
        | "equipe_recap_camille"
        | "agents_minutes_80"
        | "agents_minutes_epuisees"
        | "secretaire_message"
        | "synthese_mois"
        | "paiement_relance"
        | "chantier_attribue"
        | "demarrage_du"
        | "demarrage_paye"
        | "recrutement_reunion"
        | "recrutement_rappel"
        | "recrutement_annulation"
        | "recrutement_reponse"
        | "recrutement_demo"
        | "conseiller_semaine"
        | "recrutement_recue"
        | "essai_fin_proche"
        | "abonnement_reconduction"
        | "abonnement_arret"
        | "equipe_nouvelle_candidature"
        | "conseiller_urssaf"
        | "conseiller_prime"
        | "conseiller_relance"
        | "conseiller_fin_essai"
        | "conseiller_lien"
        | "conseiller_releve"
        | "conseiller_contact"
        | "conseiller_annonce"
        | "travaux_modifies"
        | "artisan_en_route"
        | "recap_demain"
        | "recap_semaine"
        | "brouillon_devis_pret"
        | "rdv_annule"
        | "devis_client"
        | "avenant_recu"
        | "avenant_signe"
        | "avenant_refuse"
        | "acompte_avenant_paye"
        | "virement_annonce"
        | "situation_payee"
        | "retenue_echeance"
        | "retenue_reserve"
        | "retenue_reserve_levee"
        | "ticket_envoye"
        | "factures_email_recues"
        | "factures_email_refusees"
        | "signalement_decide"
        | "artisan_injoignable"
        | "nouvelle_selection"
        | "avoir_remboursement"
        | "factures_electroniques_recues"
        | "rdv_a_decaler"
        | "equipe_aide_demandee"
        | "conseiller_aide"
        | "aide_visio"
        | "aide_injoignable"
        | "aide_lien"
        | "assistante_rappel"
        | "assistante_message"
        | "virement_parti"
        | "virement_arrive"
        | "virement_refuse"
        | "equipe_cout_assistante"
        | "conseiller_livret"
        | "conseiller_mot";
      partner_commission_kind: "demande_qualifiee" | "abonne_payant";
      partner_commission_status: "en_attente" | "validee" | "payee" | "annulee";
      partner_status: "actif" | "suspendu";
      payment_kind: "acompte" | "solde" | "demarrage" | "acompte_avenant" | "retenue";
      payment_status: "en_attente" | "en_cours" | "paye" | "echoue" | "annule";
      project_budget: "moins_1000" | "1000_5000" | "5000_15000" | "15000_50000" | "plus_50000";
      project_date_mode: "des_que_possible" | "date" | "inconnue";
      project_lieu_type: "appartement" | "maison" | "jardin" | "entreprise";
      project_status: "brouillon" | "criteres_valides" | "demande_envoyee";
      project_surface: "moins_10" | "10_20" | "20_50" | "plus_50";
      prospect_status: "a_contacter" | "rdv_pris" | "demo_faite" | "pas_interesse";
      push_platform: "ios" | "android";
      quote_auto_draft_status: "a_preparer" | "en_cours" | "pret" | "echec";
      quote_line_type: "materiel" | "main_oeuvre" | "autre";
      quote_refusal_reason: "trop_cher" | "autre_artisan" | "projet_reporte" | "autre";
      quote_status: "brouillon" | "envoye" | "signe" | "refuse" | "revision_demandee" | "remplace";
      quote_unit: "u" | "h" | "jour" | "m" | "ml" | "m2" | "m3" | "kg" | "l" | "forfait";
      reception_status: "en_signature" | "signe";
      referral_status: "en_attente" | "recompense" | "annule";
      refusal_reason:
        "planning_complet" | "hors_expertise" | "hors_zone" | "autre" | "trop_petit" | "trop_gros";
      request_report_reason: "injoignable" | "faux_particulier" | "doublon" | "pas_serieuse";
      request_report_status: "en_verification" | "confirme" | "refuse";
      request_status: "envoyee" | "acceptee" | "refusee" | "expiree" | "annulee" | "a_verifier";
      review_decision: "valide" | "refuse" | "complement";
      review_status: "publie" | "masque";
      signature_request_status: "en_attente" | "signee" | "abandonnee";
      team_role: "chef" | "ouvrier";
      tender_status: "en_cours" | "envoye" | "retenu" | "perdu";
      ticket_status: "ouvert" | "en_cours" | "resolu";
      ticket_type:
        | "dossier_recherche"
        | "contact"
        | "expertise"
        | "reserves"
        | "avis"
        | "message"
        | "litige"
        | "suppression_compte"
        | "recompense"
        | "demande_sans_reponse"
        | "particulier_a_verifier"
        | "faux_particulier"
        | "accompagnement"
        | "invitation_artisan"
        | "rappel_pro"
        | "demande_signalee";
      tour_outcome: "interesse" | "a_rappeler" | "absent" | "pas_interesse" | "inscrit";
      value_for_money: "excellent" | "convenable" | "trop_cher";
      welcome_gift_item: "tshirt" | "casquette";
      zone_mode: "rayon" | "communes" | "departements" | "regions" | "france";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      accountant_export_kind: ["automatique", "manuel"],
      accountant_export_status: ["envoye", "echec"],
      accountant_period: ["mensuel", "trimestriel"],
      acquisition_channel: [
        "terrain",
        "meta",
        "google",
        "flyer",
        "salon",
        "presse",
        "radio",
        "autre",
      ],
      amendment_direction: ["plus", "moins"],
      amendment_payment_mode: ["solde", "acompte"],
      amendment_status: ["brouillon", "envoye", "signe", "refuse", "annule"],
      app_role: [
        "particulier",
        "artisan",
        "artisan_en_attente",
        "admin",
        "support",
        "commercial",
        "verification",
        "responsable_commercial",
        "marketing",
        "comptabilite",
      ],
      appointment_status: ["planifie", "annule", "effectue"],
      artisan_invitation_status: ["envoyee", "inscrit"],
      artisan_report_kind: ["client_injoignable", "client_absent", "fausse_demande"],
      artisan_status: ["brouillon", "en_verification", "valide", "refuse", "suspendu", "radie"],
      callback_mode: ["des_que_possible", "plage"],
      certification_type: [
        "rge",
        "qualifelec",
        "qualibat",
        "qualipac",
        "qualipv",
        "qualisol",
        "qualibois",
        "autre",
      ],
      chantier_event: [
        "rdv_fixe",
        "devis_envoye",
        "revision_demandee",
        "devis_refuse",
        "devis_signe",
        "acompte_paye",
        "date_confirmee",
        "demarrage",
        "fin_declaree",
        "pv_sans_reserves",
        "pv_avec_reserves",
        "reserves_levees",
        "solde_paye",
        "litige_ouvert",
        "litige_resolu",
        "litige_annule",
        "annulation",
        "renouvellement_devis",
        "demarrage_paye",
        "chantier_client",
        "avenant_envoye",
        "avenant_signe",
        "avenant_refuse",
        "avenant_annule",
        "visite_annulee",
      ],
      chantier_status: [
        "demande_envoyee",
        "rdv_planifie",
        "devis_envoye",
        "devis_en_revision",
        "devis_refuse",
        "devis_signe",
        "acompte_paye",
        "planifie",
        "en_cours",
        "travaux_termines",
        "reserves_a_lever",
        "receptionne",
        "cloture",
        "en_litige",
        "annule",
      ],
      chantier_update_kind: ["message", "photo"],
      client_cancel_reason: ["plus_besoin", "autre_artisan", "delai", "budget", "autre"],
      commercial_bonus_kind: ["validation", "abonnement"],
      commercial_bonus_status: ["en_attente", "validee", "annulee", "payee"],
      commercial_status: ["actif", "suspendu"],
      diplome_metier: [
        "cap",
        "bep",
        "bac_pro",
        "bp",
        "bts",
        "brevet_maitrise",
        "titre_pro",
        "autre",
      ],
      dispute_category: ["retard", "malfacon", "comportement", "paiement", "autre"],
      document_status: ["en_attente", "valide", "refuse", "remplace"],
      document_type: ["kbis", "decennale", "rc_pro", "identite", "urssaf"],
      expense_category: [
        "materiaux",
        "outillage",
        "location",
        "sous_traitance",
        "carburant",
        "autre",
        "abonnements",
      ],
      expense_kind: ["facture", "ticket", "avoir"],
      expense_origin: ["manuelle", "facture_electronique", "lecture_ia"],
      expense_piece_source: ["depot_groupe", "ticket", "email", "facture_electronique"],
      free_month_reason: ["parrainage", "demarrage"],
      free_month_status: ["a_appliquer", "applique"],
      invoice_kind: [
        "acompte",
        "demarrage",
        "solde",
        "libre",
        "avoir",
        "situation",
        "acompte_avenant",
      ],
      launch_member_kind: ["associe", "commercial", "validation", "autre"],
      launch_phase: ["preparation", "pre_ouverture", "lancement", "essais", "apres"],
      launch_task_status: ["a_faire", "en_cours", "fait"],
      legal_document: ["cgu", "confidentialite", "cgv_artisan"],
      message_kind: ["texte", "photo", "fichier", "vocal", "creneaux", "demande_photos", "note"],
      message_push_status: ["a_envoyer", "en_cours", "envoyee", "echec", "ignoree"],
      notification_channel: ["email", "sms", "push"],
      notification_status: ["a_envoyer", "en_cours", "envoyee", "echec", "ignoree"],
      notification_type: [
        "nouvelle_demande",
        "rdv_fixe",
        "rdv_modifie",
        "rdv_rappel",
        "chantier_annule",
        "devis_recu",
        "devis_refuse",
        "devis_modification",
        "devis_signe",
        "acompte_paye",
        "chantier_planifie",
        "demarrage_modifie",
        "travaux_termines",
        "chantier_nouveautes",
        "pv_signe",
        "reserves_emises",
        "levee_signalee",
        "levee_confirmee",
        "levee_relance",
        "solde_paye",
        "avis_recu",
        "avis_relance",
        "nouveaux_messages",
        "litige_ouvert",
        "litige_clos",
        "reponse_support",
        "dossier_valide",
        "dossier_refuse",
        "dossier_complement",
        "document_refuse",
        "document_a_renouveler",
        "document_a_renouveler_equipe",
        "compte_suspendu",
        "compte_reactive",
        "demande_annulee",
        "acces_suspendu",
        "acces_retabli",
        "equipe_nouveau_ticket",
        "equipe_dossier_a_verifier",
        "equipe_ticket_en_retard",
        "acompte_relance",
        "badge_debloque",
        "niveau_atteint",
        "planning_relance",
        "inscription_relance",
        "compte_radie",
        "reponse_contact",
        "demande_relance",
        "demande_sans_reponse",
        "abonnement_impaye",
        "parrainage_suggestion",
        "mois_offert",
        "recommandation_partenaire",
        "demande_envoyee",
        "dossier_envoye",
        "devis_relance",
        "devis_expire",
        "avis_reponse",
        "demarrage_rappel",
        "filleul_valide",
        "activation_relance",
        "finalisation_relance",
        "creneaux_proposes",
        "creneau_choisi",
        "rdv_commercial",
        "equipe_recap_camille",
        "agents_minutes_80",
        "agents_minutes_epuisees",
        "secretaire_message",
        "synthese_mois",
        "paiement_relance",
        "chantier_attribue",
        "demarrage_du",
        "demarrage_paye",
        "recrutement_reunion",
        "recrutement_rappel",
        "recrutement_annulation",
        "recrutement_reponse",
        "recrutement_demo",
        "conseiller_semaine",
        "recrutement_recue",
        "essai_fin_proche",
        "abonnement_reconduction",
        "abonnement_arret",
        "equipe_nouvelle_candidature",
        "conseiller_urssaf",
        "conseiller_prime",
        "conseiller_relance",
        "conseiller_fin_essai",
        "conseiller_lien",
        "conseiller_releve",
        "conseiller_contact",
        "conseiller_annonce",
        "travaux_modifies",
        "artisan_en_route",
        "recap_demain",
        "recap_semaine",
        "brouillon_devis_pret",
        "rdv_annule",
        "devis_client",
        "avenant_recu",
        "avenant_signe",
        "avenant_refuse",
        "acompte_avenant_paye",
        "virement_annonce",
        "situation_payee",
        "retenue_echeance",
        "retenue_reserve",
        "retenue_reserve_levee",
        "ticket_envoye",
        "factures_email_recues",
        "factures_email_refusees",
        "signalement_decide",
        "artisan_injoignable",
        "nouvelle_selection",
        "avoir_remboursement",
        "factures_electroniques_recues",
        "rdv_a_decaler",
        "equipe_aide_demandee",
        "conseiller_aide",
        "aide_visio",
        "aide_injoignable",
        "aide_lien",
        "assistante_rappel",
        "assistante_message",
        "virement_parti",
        "virement_arrive",
        "virement_refuse",
        "equipe_cout_assistante",
        "conseiller_livret",
        "conseiller_mot",
      ],
      partner_commission_kind: ["demande_qualifiee", "abonne_payant"],
      partner_commission_status: ["en_attente", "validee", "payee", "annulee"],
      partner_status: ["actif", "suspendu"],
      payment_kind: ["acompte", "solde", "demarrage", "acompte_avenant", "retenue"],
      payment_status: ["en_attente", "en_cours", "paye", "echoue", "annule"],
      project_budget: ["moins_1000", "1000_5000", "5000_15000", "15000_50000", "plus_50000"],
      project_date_mode: ["des_que_possible", "date", "inconnue"],
      project_lieu_type: ["appartement", "maison", "jardin", "entreprise"],
      project_status: ["brouillon", "criteres_valides", "demande_envoyee"],
      project_surface: ["moins_10", "10_20", "20_50", "plus_50"],
      prospect_status: ["a_contacter", "rdv_pris", "demo_faite", "pas_interesse"],
      push_platform: ["ios", "android"],
      quote_auto_draft_status: ["a_preparer", "en_cours", "pret", "echec"],
      quote_line_type: ["materiel", "main_oeuvre", "autre"],
      quote_refusal_reason: ["trop_cher", "autre_artisan", "projet_reporte", "autre"],
      quote_status: ["brouillon", "envoye", "signe", "refuse", "revision_demandee", "remplace"],
      quote_unit: ["u", "h", "jour", "m", "ml", "m2", "m3", "kg", "l", "forfait"],
      reception_status: ["en_signature", "signe"],
      referral_status: ["en_attente", "recompense", "annule"],
      refusal_reason: [
        "planning_complet",
        "hors_expertise",
        "hors_zone",
        "autre",
        "trop_petit",
        "trop_gros",
      ],
      request_report_reason: ["injoignable", "faux_particulier", "doublon", "pas_serieuse"],
      request_report_status: ["en_verification", "confirme", "refuse"],
      request_status: ["envoyee", "acceptee", "refusee", "expiree", "annulee", "a_verifier"],
      review_decision: ["valide", "refuse", "complement"],
      review_status: ["publie", "masque"],
      signature_request_status: ["en_attente", "signee", "abandonnee"],
      team_role: ["chef", "ouvrier"],
      tender_status: ["en_cours", "envoye", "retenu", "perdu"],
      ticket_status: ["ouvert", "en_cours", "resolu"],
      ticket_type: [
        "dossier_recherche",
        "contact",
        "expertise",
        "reserves",
        "avis",
        "message",
        "litige",
        "suppression_compte",
        "recompense",
        "demande_sans_reponse",
        "particulier_a_verifier",
        "faux_particulier",
        "accompagnement",
        "invitation_artisan",
        "rappel_pro",
        "demande_signalee",
      ],
      tour_outcome: ["interesse", "a_rappeler", "absent", "pas_interesse", "inscrit"],
      value_for_money: ["excellent", "convenable", "trop_cher"],
      welcome_gift_item: ["tshirt", "casquette"],
      zone_mode: ["rayon", "communes", "departements", "regions", "france"],
    },
  },
} as const;
