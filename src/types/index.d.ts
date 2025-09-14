import { ReminderFrequency } from "../enums/noteEnum";

export interface TClient {
    id: number;
    domain?: string;
    company?: string;
    location?: string;
    phone_number?: string;
    name?: string;
    plan?: string;
    limited_contact?: string;
    amount?:  number;
    limited_storage?: number;
    revenue?: string;
    last_login?: string;
    status?: string;
    due_data?: string;
    auto_block?: boolean;
    limited_user?: number;
    deal_tracking?: number;
    library_storage?: string;
    limited_pipeline?: string;
    

}
export interface TUsers {
    id?: string;
    email: string;
    password_hash: string;
    name?: string;
    avatar_url?: string;
    role?: string;
    joined?: string;
    last_login: string;
    status: string;
    createdAt: string;
    user_id: string;
    domain?: string;
    company?: string;
}
export interface TSessions {
    id?: string;
    user_id: string;
    token: string;
    expires_at: string;
}
export interface TUserPreferences {
    id?: string;
    user_id: string;
    theme: string,
    language: string;
    settings_json: string;
}
export interface TRoles {
    id?: number;
    user_id: number;
    name: string;
    color: string;
    description?: string;
    permissions?: TPermissions[];
    domain?: string;
    client_id?: number;

}
export interface TPermissions {
    id?: number;
    user_id?: number;
    role_id?: number;
    name: string;
    url: string;
    category: string;
    domain?: string;
   
}
export interface TContactCategories {
    id?: number;
    domain?: string;
    client_id?: number;
    user_id?: number;
    role?: string;
    name?: string;
    color: string;
    auth_id: number;
}
export interface TContact {
    id: number;
    category_id: number;
    domain?: string;
    client_id?: number;
    user_id: number;
    role: string;
    name: string;
    email: string;
    phone?: string;
    company?: string;
    position?: string;
    address?: string;
    website?: string;
    notes?: string;
    owner_id: string;
    is_shared?: boolean;
    map_link?: string;
    // attachments?: ContactFile[];
    category?: string;
    deletedAt?:string;
    deleted_by?: string;
    // dataContacts?: {
    //     user: name
    // };

}
export interface TContactSharing {
    id: number;
    user_id?: number;
    contact_id: number;
    shared_with_user_id: number;
    permission?: string;
}
export interface TContactAttachments {
    id: number;
    contact_id: number;
    file_name?: string;
    file_url?: string;
    file_size?: string;
    file_type?: string;
    extension?: string;
}
export interface TNote {
    id: number;
    title: string;
    content?: string;
    color?: string;
    category_id?: number;
    user_id?: number;
    is_shared?: boolean;
    is_trashed?: boolean;
    domain?: string;
}

export interface TNoteAttachments {
    id: number;
    note_id?: number;
    file_name?: string;
    file_url?: string;
    file_size?: string;
    file_type?: string;
}
export interface TNoteSharing {
    id: number;
    note_id?: number;
    user_id?: number;
    shared_with_user_id: number;
    permission?: string;
}
export interface TNotification {
    id: number;
    user_id?: number;
    email?: string;
    message?: string;
}
export interface TProductCategories {
    id: number;
    domain?: string;
    client_id?: number;
    user_id: number;
    name?: string;
    description?: string;
}
export interface TProduct {
    id: number;
    domain?: string;
    client_id?: number;
    category_id: number;
    user_id: number;
    name?: string;
    role?: string;
    price_usd?: number;
    price_khr?: number;
    cost?: number;
    inventory?: number;
    description?: string;
    type?: string;
    status?: string;
    link?: string;
    external_link?: string;
    thumbnail?: string;
}
export interface TProductAttachments {
    id: number;
    product_id: number;
    file_name?: string;
    file_url?: string;
    file_size?: string;
    extention?: string;
    external_link?: string
}
export interface TPipelines {
    id: number;
    domain?: string;
    client_id?: number;
    user_id?: number;
    role?: string;
    name?: string;
    description?: string;
    is_shared?: boolean;

    salesTarget?: TSaleTarget; 
}
export interface TSaleTarget {
    id: number;
    domain?: string;
    client_id?: number;
    role?: string;
    pipeline_id?: number;
    user_id?: number;
    period_type?: string;
    monthly_target_usd?: number;
    quarterly_target_usd?: number;
    yearly_target_usd?: number;
    monthly_target_khr?: number;
    quarterly_target_khr?: number;
    yearly_target_khr?: number;
    status?: string;
    sale_target?: TSaleTarget[];
}
export interface TSharePipelines {
    id: number;
    domain?: string;
    client_id?: number;
    user_id?: number;
    pipeline_id?: number;
    status_share?: string;
    email?: string;
    permission?: string;
    invited_by?: number;
}
export interface TPipelineState {
    id: number;
    domain?: string;
    client_id?: number;
    name?: string;
    user_id?: number;
    pipeline_id?: number;
    role?: string;
    color?: string;
    probability?: number;
    is_permanent?: boolean;
}
export interface TDeals {
    id?: number;
    domain?: string;
    client_id?: number;
    pipelineId?: number;
    user_id?: number;
    contactId?: number;
    productId?: number;
    stageId?: number;
    title?: string;
    value_usd?: number;
    value_khr?: number;
    probability?: number;
    expectedCloseDate?: string;
    notes?: string;
    status?: string;
    dealId?: number;
    file_size_unit?: string;
    deal_attachments?: TDealAttachments[];
    deal_teams?: TDealTeam[];
    
}

export interface TDealAttachments {
    id: number;
    deal_id?: number;
    file_name?: string;
    file_url?: string;
    file_size?: string;
    file_type?: string
    extention?: string;
    file_size_unit?: string;
    domain?: string; 
    client_id?: string;
}
export interface TDealTeam {
    id: number;
    dealId?: number;
    email?: string;
    name?: string;
    user_id?: string;
    role?: string;
    client_id?: string;
    domain?: string;
    assign_by_id?: string;
    createdAt?: string;
    updatedAt?: string;
}
export interface TNoteSharing {
    id: number;
    note_id?: number;
    user_id?: number;
    shared_with_user_id: number;
    permission?: string;
    reminder_date?: Date;
    reminder_time?: string;
    repeat?: ReminderFrequency;
}

export interface TTaskNote {
    id: number;
    content: string;
    user_id: number;
    domain: string;
    month: number;
    year: number;
    createdAt?: string;
    updatedAt?: string;
}

export interface TBoardColumn {
    id: number;
    user_id: number;
    name: string;
    color: string;
    position: number;
    createdAt?: string;
    updatedAt?: string;
}

export interface TTask {
    id: number;
    user_id: number;
    domain: string;
    boardColumnId: number;
    title: string;
    description?: string;
    due_date?: Date;
    time?: string;
    assignee_id: number;
    assignee_domain?: string;
    createdAt?: string;
    updatedAt?: string;
}