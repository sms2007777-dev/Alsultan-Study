export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17";
  };
  public: {
    Tables: {
      academic_years: {
        Row: {
          created_at: string;
          ends_on: string;
          id: string;
          is_current: boolean;
          label: string;
          school_id: string;
          starts_on: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_on: string;
          id?: string;
          is_current?: boolean;
          label: string;
          school_id: string;
          starts_on: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          ends_on?: string;
          id?: string;
          is_current?: boolean;
          label?: string;
          school_id?: string;
          starts_on?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "academic_years_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      attachments: {
        Row: {
          bucket: string;
          case_id: string | null;
          created_at: string;
          file_name: string;
          id: string;
          mime_type: string;
          owner_id: string;
          size_bytes: number;
          storage_path: string;
          student_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          bucket: string;
          case_id?: string | null;
          created_at?: string;
          file_name: string;
          id?: string;
          mime_type: string;
          owner_id: string;
          size_bytes: number;
          storage_path: string;
          student_id?: string | null;
        };
        Update: {
          bucket?: string;
          case_id?: string | null;
          created_at?: string;
          file_name?: string;
          id?: string;
          mime_type?: string;
          owner_id?: string;
          size_bytes?: number;
          storage_path?: string;
          student_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "attachments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attachments_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attachments_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      attendance: {
        Row: {
          absence_type: string;
          attachment_path: string | null;
          attendance_date: string;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          class_id: string;
          deduction_points: number;
          edit_reason: string | null;
          id: string;
          is_cancelled: boolean;
          period_number: number | null;
          reason: string | null;
          recorded_at: string;
          recorded_by: string;
          status: Database["public"]["Enums"]["attendance_status"];
          student_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          absence_type?: string;
          attachment_path?: string | null;
          attendance_date?: string;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          class_id: string;
          deduction_points?: number;
          edit_reason?: string | null;
          id?: string;
          is_cancelled?: boolean;
          period_number?: number | null;
          reason?: string | null;
          recorded_at?: string;
          recorded_by: string;
          status: Database["public"]["Enums"]["attendance_status"];
          student_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          absence_type?: string;
          attachment_path?: string | null;
          attendance_date?: string;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          class_id?: string;
          deduction_points?: number;
          edit_reason?: string | null;
          id?: string;
          is_cancelled?: boolean;
          period_number?: number | null;
          reason?: string | null;
          recorded_at?: string;
          recorded_by?: string;
          status?: Database["public"]["Enums"]["attendance_status"];
          student_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_cancelled_by_fkey";
            columns: ["cancelled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendance_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendance_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendance_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendance_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          details: NonNullable<Json>;
          entity_id: string | null;
          entity_type: string;
          id: number;
          ip_address: unknown;
          school_id: string | null;
          user_agent: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string | null;
          entity_type: string;
          id?: never;
          ip_address?: unknown;
          school_id?: string | null;
          user_agent?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string | null;
          entity_type?: string;
          id?: never;
          ip_address?: unknown;
          school_id?: string | null;
          user_agent?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_logs_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      auth_attempts: {
        Row: {
          action: string;
          created_at: string;
          email: string;
          id: number;
          reason: string | null;
          success: boolean;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          created_at?: string;
          email: string;
          id?: never;
          reason?: string | null;
          success?: boolean;
          user_id?: string | null;
        };
        Update: {
          action?: string;
          created_at?: string;
          email?: string;
          id?: never;
          reason?: string | null;
          success?: boolean;
          user_id?: string | null;
        };
        Relationships: [];
      };
      badge_automatic_rules: {
        Row: {
          badge_description: string | null;
          badge_icon: string;
          badge_name: string;
          created_at: string;
          display_order: number;
          id: string;
          is_active: boolean;
          school_id: string | null;
          threshold_points: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          badge_description?: string | null;
          badge_icon?: string;
          badge_name: string;
          created_at?: string;
          display_order?: number;
          id?: string;
          is_active?: boolean;
          school_id?: string | null;
          threshold_points: number;
          updated_at?: string;
        };
        Update: {
          badge_description?: string | null;
          badge_icon?: string;
          badge_name?: string;
          created_at?: string;
          display_order?: number;
          id?: string;
          is_active?: boolean;
          school_id?: string | null;
          threshold_points?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "badge_automatic_rules_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      badges: {
        Row: {
          allowed_roles: Database["public"]["Enums"]["app_role"][];
          color: string;
          created_at: string;
          description: string | null;
          display_order: number;
          icon: string;
          id: string;
          is_active: boolean;
          is_automatic: boolean;
          is_repeatable: boolean;
          points: number;
          quick_award_enabled: boolean;
          school_id: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allowed_roles?: Database["public"]["Enums"]["app_role"][];
          color?: string;
          created_at?: string;
          description?: string | null;
          display_order?: number;
          icon?: string;
          id?: string;
          is_active?: boolean;
          is_automatic?: boolean;
          is_repeatable?: boolean;
          points?: number;
          quick_award_enabled?: boolean;
          school_id?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          allowed_roles?: Database["public"]["Enums"]["app_role"][];
          color?: string;
          created_at?: string;
          description?: string | null;
          display_order?: number;
          icon?: string;
          id?: string;
          is_active?: boolean;
          is_automatic?: boolean;
          is_repeatable?: boolean;
          points?: number;
          quick_award_enabled?: boolean;
          school_id?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "badges_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      behavior_card_shares: {
        Row: {
          card_id: string;
          created_at: string;
          created_by: string;
          expires_at: string;
          id: string;
          revoked_at: string | null;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          card_id: string;
          created_at?: string;
          created_by: string;
          expires_at: string;
          id?: string;
          revoked_at?: string | null;
          token_hash: string;
        };
        Update: {
          card_id?: string;
          created_at?: string;
          created_by?: string;
          expires_at?: string;
          id?: string;
          revoked_at?: string | null;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "behavior_card_shares_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: false;
            referencedRelation: "behavior_followup_cards";
            referencedColumns: ["id"];
          },
        ];
      };
      behavior_followup_actions: {
        Row: {
          action_type: string;
          card_id: string;
          created_at: string;
          created_by: string;
          id: string;
          notes: string;
        };
        ComputedFields: never;
        Insert: {
          action_type: string;
          card_id: string;
          created_at?: string;
          created_by: string;
          id?: string;
          notes: string;
        };
        Update: {
          action_type?: string;
          card_id?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          notes?: string;
        };
        Relationships: [
          {
            foreignKeyName: "behavior_followup_actions_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: false;
            referencedRelation: "behavior_followup_cards";
            referencedColumns: ["id"];
          },
        ];
      };
      behavior_followup_cards: {
        Row: {
          academic_year_id: string;
          created_at: string;
          created_by: string;
          id: string;
          school_id: string;
          snapshot: NonNullable<Json>;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          academic_year_id: string;
          created_at?: string;
          created_by: string;
          id?: string;
          school_id: string;
          snapshot: NonNullable<Json>;
          student_id: string;
        };
        Update: {
          academic_year_id?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          school_id?: string;
          snapshot?: NonNullable<Json>;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "behavior_followup_cards_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      behavior_form_entries: {
        Row: {
          created_at: string;
          created_by: string;
          entry_date: string;
          field_values: NonNullable<Json>;
          form_id: string;
          id: string;
          school_id: string;
          student_id: string | null;
          summary: string | null;
          teacher_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          entry_date?: string;
          field_values?: NonNullable<Json>;
          form_id: string;
          id?: string;
          school_id: string;
          student_id?: string | null;
          summary?: string | null;
          teacher_id?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          entry_date?: string;
          field_values?: NonNullable<Json>;
          form_id?: string;
          id?: string;
          school_id?: string;
          student_id?: string | null;
          summary?: string | null;
          teacher_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "behavior_form_entries_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "behavior_form_entries_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "behavior_form_entries_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "behavior_form_entries_teacher_id_fkey";
            columns: ["teacher_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      behavior_types: {
        Row: {
          created_at: string;
          deduction_points: number | null;
          guide_category: string | null;
          id: string;
          is_active: boolean;
          kind: string;
          name: string;
          points: number;
          school_id: string;
          severity: Database["public"]["Enums"]["severity_level"];
          short_name: string | null;
          updated_at: string;
          violation_degree: number | null;
          violation_system: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deduction_points?: number | null;
          guide_category?: string | null;
          id?: string;
          is_active?: boolean;
          kind: string;
          name: string;
          points?: number;
          school_id: string;
          severity?: Database["public"]["Enums"]["severity_level"];
          short_name?: string | null;
          updated_at?: string;
          violation_degree?: number | null;
          violation_system?: string;
        };
        Update: {
          created_at?: string;
          deduction_points?: number | null;
          guide_category?: string | null;
          id?: string;
          is_active?: boolean;
          kind?: string;
          name?: string;
          points?: number;
          school_id?: string;
          severity?: Database["public"]["Enums"]["severity_level"];
          short_name?: string | null;
          updated_at?: string;
          violation_degree?: number | null;
          violation_system?: string;
        };
        Relationships: [
          {
            foreignKeyName: "behavior_types_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      behavior_violations: {
        Row: {
          assigned_to: string | null;
          behavior_type_id: string | null;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          category: string;
          created_at: string;
          deduction_points: number | null;
          description: string;
          edit_reason: string | null;
          guide_category: string | null;
          id: string;
          is_cancelled: boolean;
          location: string | null;
          occurred_at: string;
          occurrence: number | null;
          period_number: number | null;
          reported_by: string;
          resolution: string | null;
          sent_to_vice: boolean;
          severity: Database["public"]["Enums"]["severity_level"];
          status: string;
          student_id: string;
          updated_at: string;
          updated_by: string | null;
          violation_degree: number | null;
          violation_system: string | null;
        };
        ComputedFields: never;
        Insert: {
          assigned_to?: string | null;
          behavior_type_id?: string | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          category: string;
          created_at?: string;
          deduction_points?: number | null;
          description: string;
          edit_reason?: string | null;
          guide_category?: string | null;
          id?: string;
          is_cancelled?: boolean;
          location?: string | null;
          occurred_at?: string;
          occurrence?: number | null;
          period_number?: number | null;
          reported_by: string;
          resolution?: string | null;
          sent_to_vice?: boolean;
          severity: Database["public"]["Enums"]["severity_level"];
          status?: string;
          student_id: string;
          updated_at?: string;
          updated_by?: string | null;
          violation_degree?: number | null;
          violation_system?: string | null;
        };
        Update: {
          assigned_to?: string | null;
          behavior_type_id?: string | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          category?: string;
          created_at?: string;
          deduction_points?: number | null;
          description?: string;
          edit_reason?: string | null;
          guide_category?: string | null;
          id?: string;
          is_cancelled?: boolean;
          location?: string | null;
          occurred_at?: string;
          occurrence?: number | null;
          period_number?: number | null;
          reported_by?: string;
          resolution?: string | null;
          sent_to_vice?: boolean;
          severity?: Database["public"]["Enums"]["severity_level"];
          status?: string;
          student_id?: string;
          updated_at?: string;
          updated_by?: string | null;
          violation_degree?: number | null;
          violation_system?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "behavior_violations_assigned_to_fkey";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "behavior_violations_behavior_type_id_fkey";
            columns: ["behavior_type_id"];
            isOneToOne: false;
            referencedRelation: "behavior_types";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "behavior_violations_cancelled_by_fkey";
            columns: ["cancelled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "behavior_violations_reported_by_fkey";
            columns: ["reported_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "behavior_violations_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "behavior_violations_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      case_actions: {
        Row: {
          action_type: string;
          actor_id: string;
          approved_at: string | null;
          case_id: string;
          created_at: string;
          from_status: Database["public"]["Enums"]["case_status"] | null;
          guardian_contact: string | null;
          guidance_action: string | null;
          id: string;
          is_final: boolean;
          notes: string | null;
          to_status: Database["public"]["Enums"]["case_status"] | null;
          treatment_plan: string | null;
        };
        ComputedFields: never;
        Insert: {
          action_type: string;
          actor_id: string;
          approved_at?: string | null;
          case_id: string;
          created_at?: string;
          from_status?: Database["public"]["Enums"]["case_status"] | null;
          guardian_contact?: string | null;
          guidance_action?: string | null;
          id?: string;
          is_final?: boolean;
          notes?: string | null;
          to_status?: Database["public"]["Enums"]["case_status"] | null;
          treatment_plan?: string | null;
        };
        Update: {
          action_type?: string;
          actor_id?: string;
          approved_at?: string | null;
          case_id?: string;
          created_at?: string;
          from_status?: Database["public"]["Enums"]["case_status"] | null;
          guardian_contact?: string | null;
          guidance_action?: string | null;
          id?: string;
          is_final?: boolean;
          notes?: string | null;
          to_status?: Database["public"]["Enums"]["case_status"] | null;
          treatment_plan?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "case_actions_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "case_actions_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "cases";
            referencedColumns: ["id"];
          },
        ];
      };
      cases: {
        Row: {
          assigned_to: string | null;
          case_type: string;
          created_at: string;
          description: string;
          due_at: string | null;
          final_action: string | null;
          final_approved_at: string | null;
          final_approved_by: string | null;
          id: string;
          occurred_at: string;
          priority: Database["public"]["Enums"]["severity_level"];
          problem_details: string | null;
          referral_reason: string | null;
          referred_by: string;
          referrer_action: string | null;
          resolved_at: string | null;
          routed_at: string | null;
          routed_by: string | null;
          status: Database["public"]["Enums"]["case_status"];
          student_id: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_to?: string | null;
          case_type?: string;
          created_at?: string;
          description: string;
          due_at?: string | null;
          final_action?: string | null;
          final_approved_at?: string | null;
          final_approved_by?: string | null;
          id?: string;
          occurred_at?: string;
          priority?: Database["public"]["Enums"]["severity_level"];
          problem_details?: string | null;
          referral_reason?: string | null;
          referred_by: string;
          referrer_action?: string | null;
          resolved_at?: string | null;
          routed_at?: string | null;
          routed_by?: string | null;
          status?: Database["public"]["Enums"]["case_status"];
          student_id: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          assigned_to?: string | null;
          case_type?: string;
          created_at?: string;
          description?: string;
          due_at?: string | null;
          final_action?: string | null;
          final_approved_at?: string | null;
          final_approved_by?: string | null;
          id?: string;
          occurred_at?: string;
          priority?: Database["public"]["Enums"]["severity_level"];
          problem_details?: string | null;
          referral_reason?: string | null;
          referred_by?: string;
          referrer_action?: string | null;
          resolved_at?: string | null;
          routed_at?: string | null;
          routed_by?: string | null;
          status?: Database["public"]["Enums"]["case_status"];
          student_id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cases_assigned_to_fkey";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cases_final_approved_by_fkey";
            columns: ["final_approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cases_referred_by_fkey";
            columns: ["referred_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cases_routed_by_fkey";
            columns: ["routed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cases_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      class_attendance_observations: {
        Row: {
          attendance_date: string;
          class_id: string;
          id: string;
          recorded_at: string;
          recorded_by: string;
        };
        ComputedFields: never;
        Insert: {
          attendance_date?: string;
          class_id: string;
          id?: string;
          recorded_at?: string;
          recorded_by: string;
        };
        Update: {
          attendance_date?: string;
          class_id?: string;
          id?: string;
          recorded_at?: string;
          recorded_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "class_attendance_observations_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_attendance_observations_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      class_participation: {
        Row: {
          class_id: string;
          created_at: string;
          id: string;
          level: string;
          note: string | null;
          participation_date: string;
          score: number;
          student_id: string;
          teacher_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          class_id: string;
          created_at?: string;
          id?: string;
          level?: string;
          note?: string | null;
          participation_date?: string;
          score?: number;
          student_id: string;
          teacher_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          class_id?: string;
          created_at?: string;
          id?: string;
          level?: string;
          note?: string | null;
          participation_date?: string;
          score?: number;
          student_id?: string;
          teacher_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "class_participation_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_participation_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_participation_teacher_id_fkey";
            columns: ["teacher_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_participation_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      classes: {
        Row: {
          academic_year_id: string;
          capacity: number | null;
          created_at: string;
          grade_id: string;
          id: string;
          name: string;
          room: string | null;
          school_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          academic_year_id: string;
          capacity?: number | null;
          created_at?: string;
          grade_id: string;
          id?: string;
          name: string;
          room?: string | null;
          school_id: string;
          updated_at?: string;
        };
        Update: {
          academic_year_id?: string;
          capacity?: number | null;
          created_at?: string;
          grade_id?: string;
          id?: string;
          name?: string;
          room?: string | null;
          school_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "classes_academic_year_id_fkey";
            columns: ["academic_year_id"];
            isOneToOne: false;
            referencedRelation: "academic_years";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "classes_grade_id_fkey";
            columns: ["grade_id"];
            isOneToOne: false;
            referencedRelation: "grades";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "classes_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      communication_settings: {
        Row: {
          configured_by: string | null;
          created_at: string;
          id: string;
          otp_enabled: boolean;
          otp_expiry_minutes: number;
          school_id: string;
          sender_name: string | null;
          sms_enabled: boolean;
          sms_provider: string;
          updated_at: string;
          whatsapp_enabled: boolean;
        };
        ComputedFields: never;
        Insert: {
          configured_by?: string | null;
          created_at?: string;
          id?: string;
          otp_enabled?: boolean;
          otp_expiry_minutes?: number;
          school_id: string;
          sender_name?: string | null;
          sms_enabled?: boolean;
          sms_provider?: string;
          updated_at?: string;
          whatsapp_enabled?: boolean;
        };
        Update: {
          configured_by?: string | null;
          created_at?: string;
          id?: string;
          otp_enabled?: boolean;
          otp_expiry_minutes?: number;
          school_id?: string;
          sender_name?: string | null;
          sms_enabled?: boolean;
          sms_provider?: string;
          updated_at?: string;
          whatsapp_enabled?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "communication_settings_configured_by_fkey";
            columns: ["configured_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "communication_settings_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: true;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      exam_scores: {
        Row: {
          created_at: string;
          exam_id: string;
          id: string;
          points: number;
          recorded_by: string;
          score: number;
          student_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          exam_id: string;
          id?: string;
          points?: number;
          recorded_by: string;
          score: number;
          student_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          exam_id?: string;
          id?: string;
          points?: number;
          recorded_by?: string;
          score?: number;
          student_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "exam_scores_exam_id_fkey";
            columns: ["exam_id"];
            isOneToOne: false;
            referencedRelation: "exams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exam_scores_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exam_scores_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exam_scores_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      exams: {
        Row: {
          class_id: string;
          created_at: string;
          exam_date: string;
          id: string;
          max_score: number;
          school_id: string;
          subject_id: string;
          teacher_id: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          class_id: string;
          created_at?: string;
          exam_date?: string;
          id?: string;
          max_score?: number;
          school_id: string;
          subject_id: string;
          teacher_id: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          class_id?: string;
          created_at?: string;
          exam_date?: string;
          id?: string;
          max_score?: number;
          school_id?: string;
          subject_id?: string;
          teacher_id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "exams_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exams_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exams_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exams_teacher_id_fkey";
            columns: ["teacher_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      follow_up_records: {
        Row: {
          class_id: string | null;
          created_at: string;
          created_by: string;
          grade_id: string | null;
          id: string;
          layout: NonNullable<Json>;
          school_id: string;
          subject_id: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          class_id?: string | null;
          created_at?: string;
          created_by: string;
          grade_id?: string | null;
          id?: string;
          layout?: NonNullable<Json>;
          school_id: string;
          subject_id?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          class_id?: string | null;
          created_at?: string;
          created_by?: string;
          grade_id?: string | null;
          id?: string;
          layout?: NonNullable<Json>;
          school_id?: string;
          subject_id?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "follow_up_records_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "follow_up_records_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "follow_up_records_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "follow_up_records_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id"];
          },
        ];
      };
      grades: {
        Row: {
          created_at: string;
          id: string;
          level_number: number;
          name: string;
          school_id: string;
          stage_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          level_number: number;
          name: string;
          school_id: string;
          stage_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          level_number?: number;
          name?: string;
          school_id?: string;
          stage_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "grades_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "grades_stage_id_fkey";
            columns: ["stage_id"];
            isOneToOne: false;
            referencedRelation: "school_stages";
            referencedColumns: ["id"];
          },
        ];
      };
      guardian_message_templates: {
        Row: {
          body: string;
          category: string;
          created_at: string;
          created_by: string | null;
          id: string;
          is_active: boolean;
          school_id: string;
          sort_order: number;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_active?: boolean;
          school_id?: string;
          sort_order?: number;
          title: string;
          updated_at?: string;
        };
        Update: {
          body?: string;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_active?: boolean;
          school_id?: string;
          sort_order?: number;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "guardian_message_templates_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      initiatives: {
        Row: {
          archive_base_end: string | null;
          archive_base_start: string | null;
          archive_baseline_id: string | null;
          base_end: string;
          base_start: string;
          class_id: string | null;
          class_ids: string[] | null;
          created_at: string;
          created_by: string;
          description: string | null;
          domain: string;
          eval_end: string | null;
          eval_start: string;
          excluded_dates: string[];
          id: string;
          include_violations: boolean;
          school_id: string;
          stage_ids: string[] | null;
          target_percent: number | null;
          title: string;
          updated_at: string;
          violation_count_mode: string;
          violation_excluded_dates: string[];
        };
        ComputedFields: never;
        Insert: {
          archive_base_end?: string | null;
          archive_base_start?: string | null;
          archive_baseline_id?: string | null;
          base_end: string;
          base_start: string;
          class_id?: string | null;
          class_ids?: string[] | null;
          created_at?: string;
          created_by: string;
          description?: string | null;
          domain?: string;
          eval_end?: string | null;
          eval_start: string;
          excluded_dates?: string[];
          id?: string;
          include_violations?: boolean;
          school_id: string;
          stage_ids?: string[] | null;
          target_percent?: number | null;
          title: string;
          updated_at?: string;
          violation_count_mode?: string;
          violation_excluded_dates?: string[];
        };
        Update: {
          archive_base_end?: string | null;
          archive_base_start?: string | null;
          archive_baseline_id?: string | null;
          base_end?: string;
          base_start?: string;
          class_id?: string | null;
          class_ids?: string[] | null;
          created_at?: string;
          created_by?: string;
          description?: string | null;
          domain?: string;
          eval_end?: string | null;
          eval_start?: string;
          excluded_dates?: string[];
          id?: string;
          include_violations?: boolean;
          school_id?: string;
          stage_ids?: string[] | null;
          target_percent?: number | null;
          title?: string;
          updated_at?: string;
          violation_count_mode?: string;
          violation_excluded_dates?: string[];
        };
        Relationships: [
          {
            foreignKeyName: "initiatives_archive_baseline_id_fkey";
            columns: ["archive_baseline_id"];
            isOneToOne: false;
            referencedRelation: "school_archive_entries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "initiatives_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "initiatives_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "initiatives_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      lateness: {
        Row: {
          attachment_path: string | null;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          class_id: string;
          created_at: string;
          deduction_points: number;
          edit_reason: string | null;
          excused: boolean;
          id: string;
          is_cancelled: boolean;
          late_date: string;
          late_type: string;
          minutes_late: number;
          period_number: number | null;
          reason: string | null;
          recorded_by: string;
          student_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          attachment_path?: string | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          class_id: string;
          created_at?: string;
          deduction_points?: number;
          edit_reason?: string | null;
          excused?: boolean;
          id?: string;
          is_cancelled?: boolean;
          late_date?: string;
          late_type?: string;
          minutes_late: number;
          period_number?: number | null;
          reason?: string | null;
          recorded_by: string;
          student_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          attachment_path?: string | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          class_id?: string;
          created_at?: string;
          deduction_points?: number;
          edit_reason?: string | null;
          excused?: boolean;
          id?: string;
          is_cancelled?: boolean;
          late_date?: string;
          late_type?: string;
          minutes_late?: number;
          period_number?: number | null;
          reason?: string | null;
          recorded_by?: string;
          student_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "lateness_cancelled_by_fkey";
            columns: ["cancelled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lateness_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lateness_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lateness_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lateness_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      madrasati_student_aliases: {
        Row: {
          id: string;
          school_id: string;
          source_classroom: string;
          source_name: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          school_id: string;
          source_classroom: string;
          source_name: string;
          student_id: string;
        };
        Update: {
          id?: string;
          school_id?: string;
          source_classroom?: string;
          source_name?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "madrasati_student_aliases_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "madrasati_student_aliases_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      motivation_settings: {
        Row: {
          created_at: string;
          daily_entry_limit: number;
          deduct_violations_from_points: boolean;
          encouragement_enabled: boolean;
          id: string;
          points_paused_at: string | null;
          quick_badge_enabled: boolean;
          school_id: string;
          season_ends_on: string | null;
          season_label: string;
          season_starts_on: string | null;
          teacher_points: NonNullable<Json>;
          teacher_ranking_enabled: boolean;
          updated_at: string;
          updated_by: string | null;
          weekly_points_cap: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          daily_entry_limit?: number;
          deduct_violations_from_points?: boolean;
          encouragement_enabled?: boolean;
          id?: string;
          points_paused_at?: string | null;
          quick_badge_enabled?: boolean;
          school_id: string;
          season_ends_on?: string | null;
          season_label?: string;
          season_starts_on?: string | null;
          teacher_points?: NonNullable<Json>;
          teacher_ranking_enabled?: boolean;
          updated_at?: string;
          updated_by?: string | null;
          weekly_points_cap?: number | null;
        };
        Update: {
          created_at?: string;
          daily_entry_limit?: number;
          deduct_violations_from_points?: boolean;
          encouragement_enabled?: boolean;
          id?: string;
          points_paused_at?: string | null;
          quick_badge_enabled?: boolean;
          school_id?: string;
          season_ends_on?: string | null;
          season_label?: string;
          season_starts_on?: string | null;
          teacher_points?: NonNullable<Json>;
          teacher_ranking_enabled?: boolean;
          updated_at?: string;
          updated_by?: string | null;
          weekly_points_cap?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "motivation_settings_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: true;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "motivation_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      nafes_question_outcomes: {
        Row: {
          created_at: string;
          domain_name: string | null;
          id: string;
          outcome_code: string;
          outcome_description: string | null;
          outcome_id: string;
          outcome_title: string;
          question_id: string;
          test_id: string;
          weight: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          domain_name?: string | null;
          id?: string;
          outcome_code?: string;
          outcome_description?: string | null;
          outcome_id: string;
          outcome_title?: string;
          question_id: string;
          test_id: string;
          weight?: number;
        };
        Update: {
          created_at?: string;
          domain_name?: string | null;
          id?: string;
          outcome_code?: string;
          outcome_description?: string | null;
          outcome_id?: string;
          outcome_title?: string;
          question_id?: string;
          test_id?: string;
          weight?: number;
        };
        Relationships: [
          {
            foreignKeyName: "nafes_question_outcomes_outcome_id_fkey";
            columns: ["outcome_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_outcomes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_question_outcomes_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "nafes_test_questions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_question_outcomes_test_id_fkey";
            columns: ["test_id"];
            isOneToOne: false;
            referencedRelation: "nafes_tests";
            referencedColumns: ["id"];
          },
        ];
      };
      nafes_question_scores: {
        Row: {
          created_at: string;
          id: string;
          question_id: string;
          result_id: string;
          score: number;
          test_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          question_id: string;
          result_id: string;
          score: number;
          test_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          question_id?: string;
          result_id?: string;
          score?: number;
          test_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "nafes_question_scores_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "nafes_test_questions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_question_scores_result_id_fkey";
            columns: ["result_id"];
            isOneToOne: false;
            referencedRelation: "nafes_outcome_results";
            referencedColumns: ["result_id"];
          },
          {
            foreignKeyName: "nafes_question_scores_result_id_fkey";
            columns: ["result_id"];
            isOneToOne: false;
            referencedRelation: "nafes_result_totals";
            referencedColumns: ["result_id"];
          },
          {
            foreignKeyName: "nafes_question_scores_result_id_fkey";
            columns: ["result_id"];
            isOneToOne: false;
            referencedRelation: "nafes_student_results";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_question_scores_test_id_fkey";
            columns: ["test_id"];
            isOneToOne: false;
            referencedRelation: "nafes_tests";
            referencedColumns: ["id"];
          },
        ];
      };
      nafes_remediation_plans: {
        Row: {
          action: string | null;
          activities: string | null;
          baseline_test_id: string | null;
          class_id: string | null;
          created_at: string;
          created_by: string;
          executed_on: string | null;
          followup_test_id: string | null;
          grade_id: string;
          id: string;
          notes: string | null;
          outcome_id: string;
          planned_on: string | null;
          school_id: string;
          skill: string | null;
          status: string;
          subject_id: string;
          teacher_id: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          action?: string | null;
          activities?: string | null;
          baseline_test_id?: string | null;
          class_id?: string | null;
          created_at?: string;
          created_by: string;
          executed_on?: string | null;
          followup_test_id?: string | null;
          grade_id: string;
          id?: string;
          notes?: string | null;
          outcome_id: string;
          planned_on?: string | null;
          school_id: string;
          skill?: string | null;
          status?: string;
          subject_id: string;
          teacher_id?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          action?: string | null;
          activities?: string | null;
          baseline_test_id?: string | null;
          class_id?: string | null;
          created_at?: string;
          created_by?: string;
          executed_on?: string | null;
          followup_test_id?: string | null;
          grade_id?: string;
          id?: string;
          notes?: string | null;
          outcome_id?: string;
          planned_on?: string | null;
          school_id?: string;
          skill?: string | null;
          status?: string;
          subject_id?: string;
          teacher_id?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "nafes_remediation_plans_baseline_test_id_fkey";
            columns: ["baseline_test_id"];
            isOneToOne: false;
            referencedRelation: "nafes_tests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_remediation_plans_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_remediation_plans_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_remediation_plans_followup_test_id_fkey";
            columns: ["followup_test_id"];
            isOneToOne: false;
            referencedRelation: "nafes_tests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_remediation_plans_grade_id_fkey";
            columns: ["grade_id"];
            isOneToOne: false;
            referencedRelation: "grades";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_remediation_plans_outcome_id_fkey";
            columns: ["outcome_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_outcomes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_remediation_plans_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_remediation_plans_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_subjects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_remediation_plans_teacher_id_fkey";
            columns: ["teacher_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      nafes_remediation_students: {
        Row: {
          created_at: string;
          plan_id: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          plan_id: string;
          student_id: string;
        };
        Update: {
          created_at?: string;
          plan_id?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "nafes_remediation_students_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "nafes_remediation_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_remediation_students_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      nafes_score_edits: {
        Row: {
          change: string;
          edited_at: string;
          edited_by: string | null;
          id: number;
          new_score: number | null;
          old_score: number | null;
          question_id: string | null;
          question_number: number | null;
          student_id: string;
          test_id: string;
        };
        ComputedFields: never;
        Insert: {
          change?: string;
          edited_at?: string;
          edited_by?: string | null;
          id?: never;
          new_score?: number | null;
          old_score?: number | null;
          question_id?: string | null;
          question_number?: number | null;
          student_id: string;
          test_id: string;
        };
        Update: {
          change?: string;
          edited_at?: string;
          edited_by?: string | null;
          id?: never;
          new_score?: number | null;
          old_score?: number | null;
          question_id?: string | null;
          question_number?: number | null;
          student_id?: string;
          test_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "nafes_score_edits_edited_by_fkey";
            columns: ["edited_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_score_edits_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "nafes_test_questions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_score_edits_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_score_edits_test_id_fkey";
            columns: ["test_id"];
            isOneToOne: false;
            referencedRelation: "nafes_tests";
            referencedColumns: ["id"];
          },
        ];
      };
      nafes_settings: {
        Row: {
          change_points: number;
          created_at: string;
          id: string;
          mastery_min: number;
          school_id: string;
          support_below: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          change_points?: number;
          created_at?: string;
          id?: string;
          mastery_min?: number;
          school_id: string;
          support_below?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          change_points?: number;
          created_at?: string;
          id?: string;
          mastery_min?: number;
          school_id?: string;
          support_below?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "nafes_settings_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: true;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      nafes_student_results: {
        Row: {
          class_id: string | null;
          class_name: string;
          created_at: string;
          id: string;
          is_absent: boolean;
          recorded_by: string | null;
          student_id: string;
          test_id: string;
          total_score: number | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          class_id?: string | null;
          class_name?: string;
          created_at?: string;
          id?: string;
          is_absent?: boolean;
          recorded_by?: string | null;
          student_id: string;
          test_id: string;
          total_score?: number | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          class_id?: string | null;
          class_name?: string;
          created_at?: string;
          id?: string;
          is_absent?: boolean;
          recorded_by?: string | null;
          student_id?: string;
          test_id?: string;
          total_score?: number | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "nafes_student_results_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_student_results_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_student_results_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_student_results_test_id_fkey";
            columns: ["test_id"];
            isOneToOne: false;
            referencedRelation: "nafes_tests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_student_results_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      nafes_test_questions: {
        Row: {
          correct_answer: string | null;
          created_at: string;
          id: string;
          max_score: number;
          question_number: number;
          reference: string | null;
          test_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          correct_answer?: string | null;
          created_at?: string;
          id?: string;
          max_score?: number;
          question_number: number;
          reference?: string | null;
          test_id: string;
          updated_at?: string;
        };
        Update: {
          correct_answer?: string | null;
          created_at?: string;
          id?: string;
          max_score?: number;
          question_number?: number;
          reference?: string | null;
          test_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "nafes_test_questions_test_id_fkey";
            columns: ["test_id"];
            isOneToOne: false;
            referencedRelation: "nafes_tests";
            referencedColumns: ["id"];
          },
        ];
      };
      nafes_tests: {
        Row: {
          answer_key_path: string | null;
          approved_at: string | null;
          approved_by: string | null;
          created_at: string;
          created_by: string;
          description: string | null;
          entry_mode: string;
          grade_id: string;
          id: string;
          question_count: number;
          school_id: string;
          status: string;
          subject_id: string;
          term_id: string | null;
          test_date: string;
          test_file_path: string | null;
          test_number: number;
          title: string;
          total_score: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          answer_key_path?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          created_at?: string;
          created_by: string;
          description?: string | null;
          entry_mode?: string;
          grade_id: string;
          id?: string;
          question_count?: number;
          school_id: string;
          status?: string;
          subject_id: string;
          term_id?: string | null;
          test_date?: string;
          test_file_path?: string | null;
          test_number?: number;
          title: string;
          total_score: number;
          updated_at?: string;
        };
        Update: {
          answer_key_path?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          created_at?: string;
          created_by?: string;
          description?: string | null;
          entry_mode?: string;
          grade_id?: string;
          id?: string;
          question_count?: number;
          school_id?: string;
          status?: string;
          subject_id?: string;
          term_id?: string | null;
          test_date?: string;
          test_file_path?: string | null;
          test_number?: number;
          title?: string;
          total_score?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "nafes_tests_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_tests_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_tests_grade_id_fkey";
            columns: ["grade_id"];
            isOneToOne: false;
            referencedRelation: "grades";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_tests_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_tests_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_subjects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_tests_term_id_fkey";
            columns: ["term_id"];
            isOneToOne: false;
            referencedRelation: "school_terms";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string;
          channel: Database["public"]["Enums"]["notification_channel"];
          created_at: string;
          error_message: string | null;
          id: string;
          parent_id: string | null;
          provider_message_id: string | null;
          read_at: string | null;
          recipient_id: string | null;
          sent_at: string | null;
          sent_by: string | null;
          status: string;
          student_id: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          channel: Database["public"]["Enums"]["notification_channel"];
          created_at?: string;
          error_message?: string | null;
          id?: string;
          parent_id?: string | null;
          provider_message_id?: string | null;
          read_at?: string | null;
          recipient_id?: string | null;
          sent_at?: string | null;
          sent_by?: string | null;
          status?: string;
          student_id?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          body?: string;
          channel?: Database["public"]["Enums"]["notification_channel"];
          created_at?: string;
          error_message?: string | null;
          id?: string;
          parent_id?: string | null;
          provider_message_id?: string | null;
          read_at?: string | null;
          recipient_id?: string | null;
          sent_at?: string | null;
          sent_by?: string | null;
          status?: string;
          student_id?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "parents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey";
            columns: ["recipient_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_sent_by_fkey";
            columns: ["sent_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      parents: {
        Row: {
          created_at: string;
          email: string | null;
          full_name: string;
          id: string;
          phone: string;
          preferred_channel: Database["public"]["Enums"]["notification_channel"];
          school_id: string;
          updated_at: string;
          verified_at: string | null;
          whatsapp_phone: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email?: string | null;
          full_name: string;
          id?: string;
          phone: string;
          preferred_channel?: Database["public"]["Enums"]["notification_channel"];
          school_id: string;
          updated_at?: string;
          verified_at?: string | null;
          whatsapp_phone?: string | null;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id?: string;
          phone?: string;
          preferred_channel?: Database["public"]["Enums"]["notification_channel"];
          school_id?: string;
          updated_at?: string;
          verified_at?: string | null;
          whatsapp_phone?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "parents_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      positive_behaviors: {
        Row: {
          attachment_path: string | null;
          awarded_at: string;
          awarded_by: string;
          behavior_type_id: string | null;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          category: string;
          created_at: string;
          description: string;
          edit_reason: string | null;
          encouragement_message: string | null;
          id: string;
          is_cancelled: boolean;
          occurred_on: string;
          period_number: number | null;
          points: number;
          student_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          attachment_path?: string | null;
          awarded_at?: string;
          awarded_by: string;
          behavior_type_id?: string | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          category: string;
          created_at?: string;
          description: string;
          edit_reason?: string | null;
          encouragement_message?: string | null;
          id?: string;
          is_cancelled?: boolean;
          occurred_on?: string;
          period_number?: number | null;
          points: number;
          student_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          attachment_path?: string | null;
          awarded_at?: string;
          awarded_by?: string;
          behavior_type_id?: string | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          category?: string;
          created_at?: string;
          description?: string;
          edit_reason?: string | null;
          encouragement_message?: string | null;
          id?: string;
          is_cancelled?: boolean;
          occurred_on?: string;
          period_number?: number | null;
          points?: number;
          student_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "positive_behaviors_awarded_by_fkey";
            columns: ["awarded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "positive_behaviors_behavior_type_id_fkey";
            columns: ["behavior_type_id"];
            isOneToOne: false;
            referencedRelation: "behavior_types";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "positive_behaviors_cancelled_by_fkey";
            columns: ["cancelled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "positive_behaviors_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "positive_behaviors_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          is_active: boolean;
          must_change_password: boolean;
          national_id: string | null;
          phone: string | null;
          preferences: NonNullable<Json>;
          school_id: string | null;
          staff_specialty: string | null;
          updated_at: string;
          username: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          created_at?: string;
          email: string;
          full_name: string;
          id: string;
          is_active?: boolean;
          must_change_password?: boolean;
          national_id?: string | null;
          phone?: string | null;
          preferences?: NonNullable<Json>;
          school_id?: string | null;
          staff_specialty?: string | null;
          updated_at?: string;
          username: string;
        };
        Update: {
          avatar_path?: string | null;
          created_at?: string;
          email?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          must_change_password?: boolean;
          national_id?: string | null;
          phone?: string | null;
          preferences?: NonNullable<Json>;
          school_id?: string | null;
          staff_specialty?: string | null;
          updated_at?: string;
          username?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      record_edit_settings: {
        Row: {
          allow_admin_override: boolean;
          allow_cancel: boolean;
          allow_edit: boolean;
          created_at: string;
          edit_window_hours: number;
          id: string;
          school_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          allow_admin_override?: boolean;
          allow_cancel?: boolean;
          allow_edit?: boolean;
          created_at?: string;
          edit_window_hours?: number;
          id?: string;
          school_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          allow_admin_override?: boolean;
          allow_cancel?: boolean;
          allow_edit?: boolean;
          created_at?: string;
          edit_window_hours?: number;
          id?: string;
          school_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "record_edit_settings_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: true;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "record_edit_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      report_letterhead: {
        Row: {
          academic_year: string | null;
          counselor_name: string | null;
          created_at: string;
          department: string | null;
          education_directorate: string | null;
          id: string;
          ministry_logo_path: string | null;
          principal_name: string | null;
          rules_url: string | null;
          school_id: string;
          school_name: string | null;
          updated_at: string;
          updated_by: string | null;
          vice_principal_name: string | null;
        };
        ComputedFields: never;
        Insert: {
          academic_year?: string | null;
          counselor_name?: string | null;
          created_at?: string;
          department?: string | null;
          education_directorate?: string | null;
          id?: string;
          ministry_logo_path?: string | null;
          principal_name?: string | null;
          rules_url?: string | null;
          school_id: string;
          school_name?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          vice_principal_name?: string | null;
        };
        Update: {
          academic_year?: string | null;
          counselor_name?: string | null;
          created_at?: string;
          department?: string | null;
          education_directorate?: string | null;
          id?: string;
          ministry_logo_path?: string | null;
          principal_name?: string | null;
          rules_url?: string | null;
          school_id?: string;
          school_name?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          vice_principal_name?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "report_letterhead_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: true;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "report_letterhead_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      saved_reports: {
        Row: {
          created_at: string;
          filters: NonNullable<Json>;
          generated_by: string | null;
          id: string;
          report_type: string;
          row_count: number;
          school_id: string | null;
          summary: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          filters?: NonNullable<Json>;
          generated_by?: string | null;
          id?: string;
          report_type: string;
          row_count?: number;
          school_id?: string | null;
          summary?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          filters?: NonNullable<Json>;
          generated_by?: string | null;
          id?: string;
          report_type?: string;
          row_count?: number;
          school_id?: string | null;
          summary?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "saved_reports_generated_by_fkey";
            columns: ["generated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "saved_reports_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      school_archive_entries: {
        Row: {
          created_at: string;
          created_by: string;
          domain: string | null;
          id: string;
          kind: string;
          manifest: NonNullable<Json>;
          payload: NonNullable<Json>;
          ready_at: string | null;
          report_html: string | null;
          school_id: string;
          source_id: string | null;
          title: string;
          year_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string;
          domain?: string | null;
          id?: string;
          kind: string;
          manifest?: NonNullable<Json>;
          payload?: NonNullable<Json>;
          ready_at?: string | null;
          report_html?: string | null;
          school_id: string;
          source_id?: string | null;
          title: string;
          year_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          domain?: string | null;
          id?: string;
          kind?: string;
          manifest?: NonNullable<Json>;
          payload?: NonNullable<Json>;
          ready_at?: string | null;
          report_html?: string | null;
          school_id?: string;
          source_id?: string | null;
          title?: string;
          year_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "school_archive_entries_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "school_archive_entries_year_id_fkey";
            columns: ["year_id"];
            isOneToOne: false;
            referencedRelation: "school_archive_years";
            referencedColumns: ["id"];
          },
        ];
      };
      school_archive_files: {
        Row: {
          created_at: string;
          entry_id: string;
          file_name: string;
          id: string;
          mime_type: string;
          sha256: string;
          size_bytes: number;
          source_bucket: string | null;
          source_path: string | null;
          storage_path: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          entry_id: string;
          file_name: string;
          id?: string;
          mime_type?: string;
          sha256: string;
          size_bytes?: number;
          source_bucket?: string | null;
          source_path?: string | null;
          storage_path: string;
        };
        Update: {
          created_at?: string;
          entry_id?: string;
          file_name?: string;
          id?: string;
          mime_type?: string;
          sha256?: string;
          size_bytes?: number;
          source_bucket?: string | null;
          source_path?: string | null;
          storage_path?: string;
        };
        Relationships: [
          {
            foreignKeyName: "school_archive_files_entry_id_fkey";
            columns: ["entry_id"];
            isOneToOne: false;
            referencedRelation: "school_archive_entries";
            referencedColumns: ["id"];
          },
        ];
      };
      school_archive_years: {
        Row: {
          closed_at: string | null;
          created_at: string;
          created_by: string;
          ends_on: string;
          id: string;
          label: string;
          school_id: string;
          starts_on: string;
        };
        ComputedFields: never;
        Insert: {
          closed_at?: string | null;
          created_at?: string;
          created_by?: string;
          ends_on: string;
          id?: string;
          label: string;
          school_id: string;
          starts_on: string;
        };
        Update: {
          closed_at?: string | null;
          created_at?: string;
          created_by?: string;
          ends_on?: string;
          id?: string;
          label?: string;
          school_id?: string;
          starts_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: "school_archive_years_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      school_holidays: {
        Row: {
          created_at: string;
          created_by: string | null;
          holiday_date: string;
          id: string;
          label: string;
          school_id: string;
          updated_at: string;
          week_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          holiday_date: string;
          id?: string;
          label?: string;
          school_id: string;
          updated_at?: string;
          week_id?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          holiday_date?: string;
          id?: string;
          label?: string;
          school_id?: string;
          updated_at?: string;
          week_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "school_holidays_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "school_holidays_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "school_holidays_week_id_fkey";
            columns: ["week_id"];
            isOneToOne: false;
            referencedRelation: "school_weeks";
            referencedColumns: ["id"];
          },
        ];
      };
      school_stages: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          order_index: number;
          school_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          order_index: number;
          school_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          order_index?: number;
          school_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "school_stages_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      school_terms: {
        Row: {
          created_at: string;
          ends_on: string;
          id: string;
          name: string;
          order_index: number;
          school_id: string;
          starts_on: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_on: string;
          id?: string;
          name: string;
          order_index?: number;
          school_id: string;
          starts_on: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          ends_on?: string;
          id?: string;
          name?: string;
          order_index?: number;
          school_id?: string;
          starts_on?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "school_terms_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      school_weeks: {
        Row: {
          created_at: string;
          ends_on: string;
          id: string;
          label: string;
          school_id: string;
          starts_on: string;
          term_id: string | null;
          updated_at: string;
          week_number: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_on: string;
          id?: string;
          label: string;
          school_id: string;
          starts_on: string;
          term_id?: string | null;
          updated_at?: string;
          week_number: number;
        };
        Update: {
          created_at?: string;
          ends_on?: string;
          id?: string;
          label?: string;
          school_id?: string;
          starts_on?: string;
          term_id?: string | null;
          updated_at?: string;
          week_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "school_weeks_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "school_weeks_term_id_fkey";
            columns: ["term_id"];
            isOneToOne: false;
            referencedRelation: "school_terms";
            referencedColumns: ["id"];
          },
        ];
      };
      schools: {
        Row: {
          academic_year_label: string;
          address: string | null;
          created_at: string;
          discipline_start_week: number | null;
          id: string;
          logo_path: string | null;
          name: string;
          occasion_enabled: boolean;
          occasion_ends_at: string | null;
          occasion_image_path: string | null;
          occasion_message: string | null;
          occasion_starts_at: string | null;
          occasion_title: string | null;
          phone: string | null;
          primary_color: string;
          principal_name: string | null;
          timezone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          academic_year_label?: string;
          address?: string | null;
          created_at?: string;
          discipline_start_week?: number | null;
          id?: string;
          logo_path?: string | null;
          name?: string;
          occasion_enabled?: boolean;
          occasion_ends_at?: string | null;
          occasion_image_path?: string | null;
          occasion_message?: string | null;
          occasion_starts_at?: string | null;
          occasion_title?: string | null;
          phone?: string | null;
          primary_color?: string;
          principal_name?: string | null;
          timezone?: string;
          updated_at?: string;
        };
        Update: {
          academic_year_label?: string;
          address?: string | null;
          created_at?: string;
          discipline_start_week?: number | null;
          id?: string;
          logo_path?: string | null;
          name?: string;
          occasion_enabled?: boolean;
          occasion_ends_at?: string | null;
          occasion_image_path?: string | null;
          occasion_message?: string | null;
          occasion_starts_at?: string | null;
          occasion_title?: string | null;
          phone?: string | null;
          primary_color?: string;
          principal_name?: string | null;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      sso_oauth_clients: {
        Row: {
          client_id: string;
          client_secret: string | null;
          created_at: string;
          provider: string;
          redirect_uri: string;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          client_secret?: string | null;
          created_at?: string;
          provider?: string;
          redirect_uri: string;
        };
        Update: {
          client_id?: string;
          client_secret?: string | null;
          created_at?: string;
          provider?: string;
          redirect_uri?: string;
        };
        Relationships: [];
      };
      staff_class_assignments: {
        Row: {
          class_id: string;
          created_at: string;
          id: string;
          is_homeroom: boolean;
          staff_id: string;
          subject_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          class_id: string;
          created_at?: string;
          id?: string;
          is_homeroom?: boolean;
          staff_id: string;
          subject_id?: string | null;
        };
        Update: {
          class_id?: string;
          created_at?: string;
          id?: string;
          is_homeroom?: boolean;
          staff_id?: string;
          subject_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "staff_class_assignments_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_class_assignments_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_class_assignments_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_subjects: {
        Row: {
          created_at: string;
          id: string;
          staff_id: string;
          subject_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          staff_id: string;
          subject_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          staff_id?: string;
          subject_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_subjects_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_subjects_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id"];
          },
        ];
      };
      standard_checklist: {
        Row: {
          category: string;
          created_by: string;
          id: string;
          notes: string;
          responsible_id: string | null;
          school_id: string;
          stage_id: string;
          status: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          created_by: string;
          id?: string;
          notes?: string;
          responsible_id?: string | null;
          school_id: string;
          stage_id: string;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          category?: string;
          created_by?: string;
          id?: string;
          notes?: string;
          responsible_id?: string | null;
          school_id?: string;
          stage_id?: string;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "standard_checklist_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_checklist_responsible_id_fkey";
            columns: ["responsible_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_checklist_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_checklist_stage_id_fkey";
            columns: ["stage_id"];
            isOneToOne: false;
            referencedRelation: "standard_stages";
            referencedColumns: ["id"];
          },
        ];
      };
      standard_cycles: {
        Row: {
          academic_year: string;
          created_at: string;
          created_by: string;
          id: string;
          mastery_min: number;
          recommendations: string;
          school_id: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          academic_year?: string;
          created_at?: string;
          created_by: string;
          id?: string;
          mastery_min?: number;
          recommendations?: string;
          school_id: string;
          title: string;
        };
        Update: {
          academic_year?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          mastery_min?: number;
          recommendations?: string;
          school_id?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "standard_cycles_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_cycles_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      standard_evidence: {
        Row: {
          checklist_id: string | null;
          created_at: string;
          created_by: string;
          description: string;
          id: string;
          issue_id: string | null;
          mime_type: string;
          plan_id: string | null;
          school_id: string;
          stage_id: string;
          storage_path: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          checklist_id?: string | null;
          created_at?: string;
          created_by: string;
          description?: string;
          id?: string;
          issue_id?: string | null;
          mime_type: string;
          plan_id?: string | null;
          school_id: string;
          stage_id: string;
          storage_path: string;
          title: string;
        };
        Update: {
          checklist_id?: string | null;
          created_at?: string;
          created_by?: string;
          description?: string;
          id?: string;
          issue_id?: string | null;
          mime_type?: string;
          plan_id?: string | null;
          school_id?: string;
          stage_id?: string;
          storage_path?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "standard_evidence_checklist_id_fkey";
            columns: ["checklist_id"];
            isOneToOne: false;
            referencedRelation: "standard_checklist";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_evidence_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_evidence_issue_id_fkey";
            columns: ["issue_id"];
            isOneToOne: false;
            referencedRelation: "standard_issues";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_evidence_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "standard_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_evidence_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_evidence_stage_id_fkey";
            columns: ["stage_id"];
            isOneToOne: false;
            referencedRelation: "standard_stages";
            referencedColumns: ["id"];
          },
        ];
      };
      standard_issues: {
        Row: {
          action: string;
          created_by: string;
          id: string;
          kind: string;
          occurred_at: string;
          responsible_id: string | null;
          school_id: string;
          stage_id: string;
          status: string;
          student_ids: string[];
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          action?: string;
          created_by: string;
          id?: string;
          kind: string;
          occurred_at?: string;
          responsible_id?: string | null;
          school_id: string;
          stage_id: string;
          status?: string;
          student_ids?: string[];
          title: string;
          updated_at?: string;
        };
        Update: {
          action?: string;
          created_by?: string;
          id?: string;
          kind?: string;
          occurred_at?: string;
          responsible_id?: string | null;
          school_id?: string;
          stage_id?: string;
          status?: string;
          student_ids?: string[];
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "standard_issues_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_issues_responsible_id_fkey";
            columns: ["responsible_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_issues_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_issues_stage_id_fkey";
            columns: ["stage_id"];
            isOneToOne: false;
            referencedRelation: "standard_stages";
            referencedColumns: ["id"];
          },
        ];
      };
      standard_participation: {
        Row: {
          absence_reason: string;
          action: string;
          class_id: string;
          id: string;
          makeup_on: string | null;
          school_id: string;
          stage_id: string;
          status: string;
          student_id: string;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          absence_reason?: string;
          action?: string;
          class_id: string;
          id?: string;
          makeup_on?: string | null;
          school_id: string;
          stage_id: string;
          status?: string;
          student_id: string;
          updated_at?: string;
          updated_by: string;
        };
        Update: {
          absence_reason?: string;
          action?: string;
          class_id?: string;
          id?: string;
          makeup_on?: string | null;
          school_id?: string;
          stage_id?: string;
          status?: string;
          student_id?: string;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "standard_participation_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_participation_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_participation_stage_id_fkey";
            columns: ["stage_id"];
            isOneToOne: false;
            referencedRelation: "standard_stages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_participation_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_participation_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      standard_plans: {
        Row: {
          action: string;
          completed_on: string | null;
          created_by: string;
          domain: string;
          id: string;
          notes: string;
          planned_on: string | null;
          school_id: string;
          skill: string;
          stage_id: string;
          status: string;
          student_ids: string[];
          subject_id: string;
          teacher_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          action?: string;
          completed_on?: string | null;
          created_by: string;
          domain?: string;
          id?: string;
          notes?: string;
          planned_on?: string | null;
          school_id: string;
          skill: string;
          stage_id: string;
          status?: string;
          student_ids?: string[];
          subject_id: string;
          teacher_id: string;
          updated_at?: string;
        };
        Update: {
          action?: string;
          completed_on?: string | null;
          created_by?: string;
          domain?: string;
          id?: string;
          notes?: string;
          planned_on?: string | null;
          school_id?: string;
          skill?: string;
          stage_id?: string;
          status?: string;
          student_ids?: string[];
          subject_id?: string;
          teacher_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "standard_plans_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_plans_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_plans_stage_id_fkey";
            columns: ["stage_id"];
            isOneToOne: false;
            referencedRelation: "standard_stages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_plans_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_plans_teacher_id_fkey";
            columns: ["teacher_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      standard_results: {
        Row: {
          class_id: string;
          domain: string;
          id: string;
          max_score: number;
          school_id: string;
          score: number;
          stage_id: string;
          student_id: string;
          subject_id: string;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          class_id: string;
          domain?: string;
          id?: string;
          max_score: number;
          school_id: string;
          score: number;
          stage_id: string;
          student_id: string;
          subject_id: string;
          updated_at?: string;
          updated_by: string;
        };
        Update: {
          class_id?: string;
          domain?: string;
          id?: string;
          max_score?: number;
          school_id?: string;
          score?: number;
          stage_id?: string;
          student_id?: string;
          subject_id?: string;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "standard_results_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_results_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_results_stage_id_fkey";
            columns: ["stage_id"];
            isOneToOne: false;
            referencedRelation: "standard_stages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_results_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_results_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "subjects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_results_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      standard_stages: {
        Row: {
          created_at: string;
          created_by: string;
          cycle_id: string;
          id: string;
          notes: string;
          phase: string;
          round_number: number;
          scheduled_on: string | null;
          school_id: string;
          sequence: number;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          cycle_id: string;
          id?: string;
          notes?: string;
          phase: string;
          round_number?: number;
          scheduled_on?: string | null;
          school_id: string;
          sequence?: number;
          title: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          cycle_id?: string;
          id?: string;
          notes?: string;
          phase?: string;
          round_number?: number;
          scheduled_on?: string | null;
          school_id?: string;
          sequence?: number;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "standard_stages_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_stages_cycle_id_fkey";
            columns: ["cycle_id"];
            isOneToOne: false;
            referencedRelation: "standard_cycles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_stages_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      standard_target_classes: {
        Row: {
          class_id: string;
          cycle_id: string;
        };
        ComputedFields: never;
        Insert: {
          class_id: string;
          cycle_id: string;
        };
        Update: {
          class_id?: string;
          cycle_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "standard_target_classes_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "standard_target_classes_cycle_id_fkey";
            columns: ["cycle_id"];
            isOneToOne: false;
            referencedRelation: "standard_cycles";
            referencedColumns: ["id"];
          },
        ];
      };
      student_badges: {
        Row: {
          awarded_at: string;
          awarded_by: string | null;
          badge_icon: string;
          badge_id: string | null;
          badge_title: string;
          created_at: string;
          id: string;
          is_automatic: boolean;
          points_granted: number;
          reason: string | null;
          revoke_reason: string | null;
          revoked_at: string | null;
          revoked_by: string | null;
          status: string;
          student_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          awarded_at?: string;
          awarded_by?: string | null;
          badge_icon?: string;
          badge_id?: string | null;
          badge_title: string;
          created_at?: string;
          id?: string;
          is_automatic?: boolean;
          points_granted?: number;
          reason?: string | null;
          revoke_reason?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
          status?: string;
          student_id: string;
          updated_at?: string;
        };
        Update: {
          awarded_at?: string;
          awarded_by?: string | null;
          badge_icon?: string;
          badge_id?: string | null;
          badge_title?: string;
          created_at?: string;
          id?: string;
          is_automatic?: boolean;
          points_granted?: number;
          reason?: string | null;
          revoke_reason?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
          status?: string;
          student_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "student_badges_awarded_by_fkey";
            columns: ["awarded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "student_badges_badge_id_fkey";
            columns: ["badge_id"];
            isOneToOne: false;
            referencedRelation: "badges";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "student_badges_revoked_by_fkey";
            columns: ["revoked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "student_badges_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      student_parents: {
        Row: {
          can_receive_messages: boolean;
          created_at: string;
          is_primary: boolean;
          parent_id: string;
          relationship: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          can_receive_messages?: boolean;
          created_at?: string;
          is_primary?: boolean;
          parent_id: string;
          relationship: string;
          student_id: string;
        };
        Update: {
          can_receive_messages?: boolean;
          created_at?: string;
          is_primary?: boolean;
          parent_id?: string;
          relationship?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "student_parents_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "parents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "student_parents_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      student_permits: {
        Row: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          class_id: string | null;
          created_at: string;
          edit_reason: string | null;
          entry_date: string;
          exit_time: string | null;
          id: string;
          is_cancelled: boolean;
          kind: string;
          note: string | null;
          permit_type: string | null;
          recorded_by: string;
          student_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          class_id?: string | null;
          created_at?: string;
          edit_reason?: string | null;
          entry_date?: string;
          exit_time?: string | null;
          id?: string;
          is_cancelled?: boolean;
          kind: string;
          note?: string | null;
          permit_type?: string | null;
          recorded_by: string;
          student_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          class_id?: string | null;
          created_at?: string;
          edit_reason?: string | null;
          entry_date?: string;
          exit_time?: string | null;
          id?: string;
          is_cancelled?: boolean;
          kind?: string;
          note?: string | null;
          permit_type?: string | null;
          recorded_by?: string;
          student_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "student_permits_cancelled_by_fkey";
            columns: ["cancelled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "student_permits_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "student_permits_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "student_permits_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "student_permits_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      student_points_ledger: {
        Row: {
          actor_id: string | null;
          balance_after: number;
          created_at: string;
          id: number;
          notes: string | null;
          points: number;
          reference_id: string | null;
          source: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          balance_after: number;
          created_at?: string;
          id?: number;
          notes?: string | null;
          points: number;
          reference_id?: string | null;
          source: string;
          student_id: string;
        };
        Update: {
          actor_id?: string | null;
          balance_after?: number;
          created_at?: string;
          id?: number;
          notes?: string | null;
          points?: number;
          reference_id?: string | null;
          source?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "student_points_ledger_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "student_points_ledger_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      students: {
        Row: {
          class_id: string | null;
          created_at: string;
          date_of_birth: string | null;
          full_name: string;
          id: string;
          national_id: string | null;
          notes: string | null;
          phone: string | null;
          profile_id: string | null;
          school_id: string;
          status: string;
          student_number: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          class_id?: string | null;
          created_at?: string;
          date_of_birth?: string | null;
          full_name: string;
          id?: string;
          national_id?: string | null;
          notes?: string | null;
          phone?: string | null;
          profile_id?: string | null;
          school_id: string;
          status?: string;
          student_number: string;
          updated_at?: string;
        };
        Update: {
          class_id?: string | null;
          created_at?: string;
          date_of_birth?: string | null;
          full_name?: string;
          id?: string;
          national_id?: string | null;
          notes?: string | null;
          phone?: string | null;
          profile_id?: string | null;
          school_id?: string;
          status?: string;
          student_number?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "students_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "students_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "students_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      subjects: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          school_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          school_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          school_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subjects_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      tanafas_achievements: {
        Row: {
          achieved_at: string;
          class_id: string | null;
          created_at: string;
          id: string;
          indicator_id: string;
          note: string | null;
          points: number;
          student_id: string;
          teacher_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          achieved_at?: string;
          class_id?: string | null;
          created_at?: string;
          id?: string;
          indicator_id: string;
          note?: string | null;
          points?: number;
          student_id: string;
          teacher_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          achieved_at?: string;
          class_id?: string | null;
          created_at?: string;
          id?: string;
          indicator_id?: string;
          note?: string | null;
          points?: number;
          student_id?: string;
          teacher_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tanafas_achievements_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_achievements_indicator_id_fkey";
            columns: ["indicator_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_indicators";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_achievements_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_achievements_teacher_id_fkey";
            columns: ["teacher_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_achievements_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      tanafas_badges: {
        Row: {
          condition_type: string;
          created_at: string;
          description: string | null;
          icon: string;
          id: string;
          is_active: boolean;
          order_index: number;
          school_id: string | null;
          subject_id: string | null;
          threshold: number;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          condition_type?: string;
          created_at?: string;
          description?: string | null;
          icon?: string;
          id?: string;
          is_active?: boolean;
          order_index?: number;
          school_id?: string | null;
          subject_id?: string | null;
          threshold?: number;
          title: string;
          updated_at?: string;
        };
        Update: {
          condition_type?: string;
          created_at?: string;
          description?: string | null;
          icon?: string;
          id?: string;
          is_active?: boolean;
          order_index?: number;
          school_id?: string | null;
          subject_id?: string | null;
          threshold?: number;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tanafas_badges_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_badges_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_subjects";
            referencedColumns: ["id"];
          },
        ];
      };
      tanafas_grades: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          order_index: number;
          stage_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          order_index?: number;
          stage_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          order_index?: number;
          stage_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tanafas_grades_stage_id_fkey";
            columns: ["stage_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_stages";
            referencedColumns: ["id"];
          },
        ];
      };
      tanafas_indicators: {
        Row: {
          created_at: string;
          created_by: string | null;
          description: string | null;
          id: string;
          is_active: boolean;
          order_index: number;
          outcome_id: string;
          points: number;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          order_index?: number;
          outcome_id: string;
          points?: number;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          order_index?: number;
          outcome_id?: string;
          points?: number;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tanafas_indicators_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_indicators_outcome_id_fkey";
            columns: ["outcome_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_outcomes";
            referencedColumns: ["id"];
          },
        ];
      };
      tanafas_outcome_tracking: {
        Row: {
          class_id: string;
          created_at: string;
          id: string;
          needs_reinforcement: boolean | null;
          outcome_id: string;
          reinforcement_done: boolean;
          teacher_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          class_id: string;
          created_at?: string;
          id?: string;
          needs_reinforcement?: boolean | null;
          outcome_id: string;
          reinforcement_done?: boolean;
          teacher_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          class_id?: string;
          created_at?: string;
          id?: string;
          needs_reinforcement?: boolean | null;
          outcome_id?: string;
          reinforcement_done?: boolean;
          teacher_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tanafas_outcome_tracking_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_outcome_tracking_outcome_id_fkey";
            columns: ["outcome_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_outcomes";
            referencedColumns: ["id"];
          },
        ];
      };
      tanafas_outcomes: {
        Row: {
          created_at: string;
          created_by: string | null;
          description: string | null;
          grade_id: string | null;
          id: string;
          is_active: boolean;
          official_code: string | null;
          order_index: number;
          subdomain_id: string | null;
          subject_id: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          grade_id?: string | null;
          id?: string;
          is_active?: boolean;
          official_code?: string | null;
          order_index?: number;
          subdomain_id?: string | null;
          subject_id: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          grade_id?: string | null;
          id?: string;
          is_active?: boolean;
          official_code?: string | null;
          order_index?: number;
          subdomain_id?: string | null;
          subject_id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tanafas_outcomes_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_outcomes_grade_id_fkey";
            columns: ["grade_id"];
            isOneToOne: false;
            referencedRelation: "grades";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_outcomes_subdomain_id_fkey";
            columns: ["subdomain_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_subdomains";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_outcomes_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_subjects";
            referencedColumns: ["id"];
          },
        ];
      };
      tanafas_plan_evidence: {
        Row: {
          created_at: string;
          execution_date: string | null;
          file_name: string | null;
          file_path: string | null;
          file_type: string | null;
          id: string;
          note: string | null;
          plan_item_id: string;
          post_score: number | null;
          pre_score: number | null;
          uploaded_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          execution_date?: string | null;
          file_name?: string | null;
          file_path?: string | null;
          file_type?: string | null;
          id?: string;
          note?: string | null;
          plan_item_id: string;
          post_score?: number | null;
          pre_score?: number | null;
          uploaded_by?: string | null;
        };
        Update: {
          created_at?: string;
          execution_date?: string | null;
          file_name?: string | null;
          file_path?: string | null;
          file_type?: string | null;
          id?: string;
          note?: string | null;
          plan_item_id?: string;
          post_score?: number | null;
          pre_score?: number | null;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tanafas_plan_evidence_plan_item_id_fkey";
            columns: ["plan_item_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_plan_items";
            referencedColumns: ["id"];
          },
        ];
      };
      tanafas_plan_items: {
        Row: {
          class_id: string | null;
          completion_percent: number;
          corrective_actions: string | null;
          created_at: string;
          created_by: string | null;
          current_level: string | null;
          day_label: string | null;
          execution_result: string | null;
          grade_id: string | null;
          id: string;
          indicator_id: string | null;
          outcome_id: string;
          plan_date: string | null;
          practices: string[];
          status: string;
          subject_id: string;
          target: string | null;
          teacher_id: string | null;
          updated_at: string;
          week_label: string | null;
        };
        ComputedFields: never;
        Insert: {
          class_id?: string | null;
          completion_percent?: number;
          corrective_actions?: string | null;
          created_at?: string;
          created_by?: string | null;
          current_level?: string | null;
          day_label?: string | null;
          execution_result?: string | null;
          grade_id?: string | null;
          id?: string;
          indicator_id?: string | null;
          outcome_id: string;
          plan_date?: string | null;
          practices?: string[];
          status?: string;
          subject_id: string;
          target?: string | null;
          teacher_id?: string | null;
          updated_at?: string;
          week_label?: string | null;
        };
        Update: {
          class_id?: string | null;
          completion_percent?: number;
          corrective_actions?: string | null;
          created_at?: string;
          created_by?: string | null;
          current_level?: string | null;
          day_label?: string | null;
          execution_result?: string | null;
          grade_id?: string | null;
          id?: string;
          indicator_id?: string | null;
          outcome_id?: string;
          plan_date?: string | null;
          practices?: string[];
          status?: string;
          subject_id?: string;
          target?: string | null;
          teacher_id?: string | null;
          updated_at?: string;
          week_label?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tanafas_plan_items_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_plan_items_grade_id_fkey";
            columns: ["grade_id"];
            isOneToOne: false;
            referencedRelation: "grades";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_plan_items_indicator_id_fkey";
            columns: ["indicator_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_indicators";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_plan_items_outcome_id_fkey";
            columns: ["outcome_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_outcomes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_plan_items_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_subjects";
            referencedColumns: ["id"];
          },
        ];
      };
      tanafas_plan_practices: {
        Row: {
          id: string;
          is_active: boolean;
          name: string;
          order_index: number;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          is_active?: boolean;
          name: string;
          order_index?: number;
        };
        Update: {
          id?: string;
          is_active?: boolean;
          name?: string;
          order_index?: number;
        };
        Relationships: [];
      };
      tanafas_settings: {
        Row: {
          created_at: string;
          id: string;
          levels: NonNullable<Json>;
          quotes: NonNullable<Json>;
          school_id: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          levels?: NonNullable<Json>;
          quotes?: NonNullable<Json>;
          school_id?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          levels?: NonNullable<Json>;
          quotes?: NonNullable<Json>;
          school_id?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tanafas_settings_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      tanafas_stages: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          order_index: number;
          school_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          order_index?: number;
          school_id?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          order_index?: number;
          school_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tanafas_stages_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      tanafas_subdomains: {
        Row: {
          created_at: string;
          created_by: string | null;
          description: string | null;
          id: string;
          is_active: boolean;
          name: string;
          order_index: number;
          school_id: string | null;
          subject_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          order_index?: number;
          school_id?: string | null;
          subject_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          order_index?: number;
          school_id?: string | null;
          subject_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tanafas_subdomains_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_subdomains_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tanafas_subdomains_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_subjects";
            referencedColumns: ["id"];
          },
        ];
      };
      tanafas_subjects: {
        Row: {
          color: string;
          created_at: string;
          icon: string;
          id: string;
          is_active: boolean;
          name: string;
          order_index: number;
          school_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          color?: string;
          created_at?: string;
          icon?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          order_index?: number;
          school_id?: string | null;
          updated_at?: string;
        };
        Update: {
          color?: string;
          created_at?: string;
          icon?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          order_index?: number;
          school_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tanafas_subjects_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      logical_attendance_days: {
        Row: {
          attendance_date: string | null;
          class_id: string | null;
          deduction_points: number | null;
          id: string | null;
          recorded_at: string | null;
          status: Database["public"]["Enums"]["attendance_status"] | null;
          student_id: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "attendance_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendance_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      logical_period_absences: {
        Row: {
          attendance_date: string | null;
          class_id: string | null;
          deduction_points: number | null;
          id: string | null;
          period_number: number | null;
          recorded_at: string | null;
          status: Database["public"]["Enums"]["attendance_status"] | null;
          student_id: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "attendance_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendance_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      nafes_outcome_results: {
        Row: {
          answered_count: number | null;
          class_id: string | null;
          max_score: number | null;
          outcome_id: string | null;
          question_count: number | null;
          result_id: string | null;
          score: number | null;
          student_id: string | null;
          test_id: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "nafes_question_outcomes_outcome_id_fkey";
            columns: ["outcome_id"];
            isOneToOne: false;
            referencedRelation: "tanafas_outcomes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_student_results_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_student_results_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_student_results_test_id_fkey";
            columns: ["test_id"];
            isOneToOne: false;
            referencedRelation: "nafes_tests";
            referencedColumns: ["id"];
          },
        ];
      };
      nafes_result_totals: {
        Row: {
          answered_count: number | null;
          class_id: string | null;
          class_name: string | null;
          is_absent: boolean | null;
          recorded_by: string | null;
          result_id: string | null;
          score: number | null;
          student_id: string | null;
          test_id: string | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "nafes_student_results_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_student_results_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_student_results_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "nafes_student_results_test_id_fkey";
            columns: ["test_id"];
            isOneToOne: false;
            referencedRelation: "nafes_tests";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      admin_delete_case: {
        Args: { _case_id: string; _reason?: string };
        Returns: undefined;
      };
      admin_delete_record: {
        Args: { _entity: string; _id: string; _reason?: string };
        Returns: undefined;
      };
      admin_reply_case: {
        Args: { _case_id: string; _notes: string };
        Returns: undefined;
      };
      admin_transfer_case: {
        Args: { _assignee_id: string; _case_id: string; _notes?: string };
        Returns: undefined;
      };
      can_edit_record: {
        Args: { _created: string; _owner: string };
        Returns: boolean;
      };
      can_manage_behavior_cards: { Args: { _school: string }; Returns: boolean };
      can_manage_message_templates: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      can_manage_records: { Args: { _user_id: string }; Returns: boolean };
      can_read_school_archive: { Args: { _school: string }; Returns: boolean };
      can_read_school_catalog: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      can_write_school_archive: { Args: { _school: string }; Returns: boolean };
      capture_school_archive: {
        Args: { _title: string; _year: string };
        Returns: string;
      };
      capture_school_archive_server: {
        Args: { _actor: string; _title: string; _year: string };
        Returns: string;
      };
      close_school_archive_year: {
        Args: { _snapshot: string; _year: string };
        Returns: undefined;
      };
      delete_behavior_type: { Args: { _id: string }; Returns: undefined };
      delete_own_attendance_record: {
        Args: { _entity: string; _id: string };
        Returns: undefined;
      };
      get_deleted_students: {
        Args: Record<PropertyKey, never>;
        Returns: {
          class_name: string;
          deleted_at: string;
          deleted_by: string;
          grade_name: string;
          id: number;
          student_name: string;
          student_number: string;
        }[];
      };
      get_leadership_user_ids: {
        Args: Record<PropertyKey, never>;
        Returns: {
          user_id: string;
        }[];
      };
      get_staff_roles: {
        Args: Record<PropertyKey, never>;
        Returns: {
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        }[];
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      import_madrasati_absence: {
        Args: { _date: string; _mode: string; _rows: Json };
        Returns: Json;
      };
      is_management: { Args: { _user_id: string }; Returns: boolean };
      is_school_staff: { Args: { _user_id: string }; Returns: boolean };
      nafes_can_manage: { Args: Record<PropertyKey, never>; Returns: boolean };
      nafes_can_record: { Args: Record<PropertyKey, never>; Returns: boolean };
      nafes_can_view_all: { Args: Record<PropertyKey, never>; Returns: boolean };
      nafes_delete_test: {
        Args: { _reason: string; _test_id: string };
        Returns: undefined;
      };
      nafes_staff_school: { Args: Record<PropertyKey, never>; Returns: string };
      nafes_teacher_class_ids: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      perform_case_action: {
        Args: {
          _action_type: string;
          _assignee_id?: string;
          _case_id: string;
          _guardian_contact?: string;
          _guidance_action?: string;
          _notes?: string;
          _treatment_plan?: string;
        };
        Returns: {
          assigned_to: string | null;
          case_type: string;
          created_at: string;
          description: string;
          due_at: string | null;
          final_action: string | null;
          final_approved_at: string | null;
          final_approved_by: string | null;
          id: string;
          occurred_at: string;
          priority: Database["public"]["Enums"]["severity_level"];
          problem_details: string | null;
          referral_reason: string | null;
          referred_by: string;
          referrer_action: string | null;
          resolved_at: string | null;
          routed_at: string | null;
          routed_by: string | null;
          status: Database["public"]["Enums"]["case_status"];
          student_id: string;
          title: string;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "cases";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      public_positive_stars: { Args: Record<PropertyKey, never>; Returns: Json };
      refresh_absence_referrals: {
        Args: { _actor: string; _student_id: string };
        Returns: undefined;
      };
      revoke_student_badge: {
        Args: { _id: string; _reason: string };
        Returns: undefined;
      };
      save_behavior_followup_card: {
        Args: {
          _recommendation: string;
          _records: string[];
          _responsible: string;
          _review_date?: string;
          _student: string;
        };
        Returns: string;
      };
      seal_school_archive: { Args: { _entry: string }; Returns: undefined };
      set_motivation_points_paused: {
        Args: { _paused: boolean; _school_id: string };
        Returns: string;
      };
      set_record_cancelled: {
        Args: {
          _cancel: boolean;
          _entity: string;
          _id: string;
          _reason?: string;
        };
        Returns: undefined;
      };
      standard_access: {
        Args: { _class?: string; _cycle: string; _write?: boolean };
        Returns: boolean;
      };
      standard_manage: { Args: { _school: string }; Returns: boolean };
      standard_stage_access: {
        Args: { _class?: string; _stage: string; _write?: boolean };
        Returns: boolean;
      };
      student_badge_points: { Args: { _student_id: string }; Returns: number };
      user_in_student_school: {
        Args: { _student: string; _user: string };
        Returns: boolean;
      };
    };
    Enums: {
      app_role:
        | "main_admin"
        | "principal"
        | "vice_principal"
        | "counselor"
        | "teacher"
        | "administrative_staff"
        | "student"
        | "activity_leader";
      attendance_status: "present" | "absent" | "excused";
      case_status:
        | "new"
        | "referred"
        | "in_progress"
        | "awaiting_guardian"
        | "resolved"
        | "closed"
        | "with_vice_principal"
        | "returned_for_completion"
        | "with_counselor"
        | "follow_up";
      notification_channel: "in_app" | "sms" | "whatsapp";
      severity_level: "low" | "medium" | "high" | "critical";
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "main_admin",
        "principal",
        "vice_principal",
        "counselor",
        "teacher",
        "administrative_staff",
        "student",
        "activity_leader",
      ],
      attendance_status: ["present", "absent", "excused"],
      case_status: [
        "new",
        "referred",
        "in_progress",
        "awaiting_guardian",
        "resolved",
        "closed",
        "with_vice_principal",
        "returned_for_completion",
        "with_counselor",
        "follow_up",
      ],
      notification_channel: ["in_app", "sms", "whatsapp"],
      severity_level: ["low", "medium", "high", "critical"],
    },
  },
} as const;
