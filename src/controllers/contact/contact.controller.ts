import { Request, Response } from "express";
import fs from 'fs';
import path from 'path';
import AdminController from "../AdminController";
import prisma from "../../config/prismaClient";
import { TContact, TContactCategories, TNotification } from "../../types";
import { uploadFileToS3, deletedFileFromS3 } from "../../aws/file.service";
import { PAGINATION } from "../../enums/Pagination";
import GlobalSocketServer from "../../socket/GlobalSocketServer";

class ContactController extends AdminController {
    public addCategories = async (req: Request, res: Response) => {
        try {
            const data: TContactCategories = req.body;
            
            if (!data.auth_id) {
                this.sendError(res, { message: 'User ID is required.' }, 400);
                return;
            };
            await prisma.contact_Categories.create({
                data: {
                    domain: data.domain,
                    client_id: data.client_id,
                    role: data.role,
                    user_id: data.auth_id,
                    name: data.name,
                    color: data.color,
                },
            });
            this.sendResponse(res, { message: 'Contact categories create successfull.' }, 201)

        } catch (err) {
            this.sendError(res, err)
        }
    };

    public getCategories = async (req: Request, res: Response) => {
        try {
            const userId = Number(req.params.id);
            const domain = req.query.domain;
            if (isNaN(userId)) {
                this.sendResponse(res, { message: 'Invalid user ID.' }, 400);
                return;
            }

            const findUser = await prisma.users.findUnique({
                where: { id: userId },
                select: { id: true, role: true }
            });

            if (!findUser) {
                this.sendResponse(res, { message: 'User not found.' }, 404);
                return;
            };

            const whereClause: any = findUser.role === 'admin' ? {} : { user_id: userId };
            if (domain) { whereClause.domain = domain; };

            const data = await prisma.contact_Categories.findMany({
                where: whereClause,
                select: {
                    id: true,
                    user_id: true,
                    role: true,
                    name: true,
                    color: true,
                }
            });
            this.sendResponse(res, data);

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public updateCategories = async (req: Request, res: Response) => {
        try {
            const cat_id = Number(req.params.id);
            const categories = req.body;

            if (isNaN(cat_id)) {
                this.sendError(res, { message: 'Category Id is required.' }, 400)
            };
            const findCat = await prisma.contact_Categories.findUnique({ where: { id: cat_id }});
            if (!findCat) {
                this.sendError(res, { message: 'Category not found.' });
            };
            await prisma.contact_Categories.update({
                where: { id: cat_id },
                data: {
                    name: categories.name,
                    color: categories.color,
                }
            });
            this.sendResponse(res, { message: 'Category updated successful.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public deleteCategories = async (req: Request, res: Response) => {
        try {
            const cat_id = Number(req.params.id);

            if (isNaN(cat_id)) {
                this.sendError(res, { message: 'Category Id is required.' }, 400)
            };
            await prisma.contact_Categories.delete({ where: { id: cat_id }});
            this.sendResponse(res, { message: 'Category deleted successful.' })

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public index = async (req: Request, res: Response) => {
        try {
            const findId = Number(req.params.id);
            const page = Number(req.query.page) || PAGINATION.DEFAULT_PAGE;
            const limit = Number(req.query.limit) || PAGINATION.DEFAULT_LIMIT;
            const skip = (page - 1) * limit;
            const search = (req.query.search as string || '').toLowerCase();
            const domain = req.query.domain as string | undefined;

            if (isNaN(findId)) {
                this.sendResponse(res, { message: 'Invalid user ID.' }, 400);
                return;
            }

            const findUser = await prisma.users.findUnique({
                where: { id: findId },
                select: { id: true, role: true }
            });

            if (!findUser) {
                this.sendResponse(res, { message: 'User not found.' }, 404);
                return;
            }

            // let contactWhere: any;
            let contactWhere: any = { is_archive: true, deletedAt: null };
            if (findUser.role !== 'admin') {
                contactWhere = {
                    AND: [
                        contactWhere,
                        {
                            OR: [
                                { user_id: findId },
                                {
                                    is_shared: true,
                                    contact_sharing: {
                                        some: {
                                            shared_with_user_id: findId
                                        }
                                    }
                                }
                            ]
                        }
                    ]
                };
            }

            // Apply domain filter if provided
            if (domain) {
                contactWhere = {
                    AND: [
                        contactWhere,
                        { domain: domain }
                    ]
                };
            }

            if (search) {
                contactWhere = {
                    AND: [
                        contactWhere,
                        {
                            OR: [
                                { name: { contains: search }},
                                { email: { contains: search }}
                            ]
                        }
                    ]
                };
            }

            const contact = await prisma.contact.findMany({
                where: contactWhere,
                skip,
                take: limit,
                orderBy: { id: 'desc' },
                select: {
                    id: true,
                    user_id: true,
                    name: true,
                    email: true,
                    company: true,
                    position: true,
                    phone: true,
                    category_id: true,
                    is_shared: true,
                    website: true,
                    address: true,
                    notes: true,
                    map_link: true,
                    user: {
                        select: {
                            id: true,
                            name: true
                        }
                    },
                    contact_category: {
                        select: {
                            id: true,
                            name: true,
                            color: true
                        }
                    },
                    contact_attachments: {
                        select: {
                            id: true,
                            file_name: true,
                            file_url: true,
                            file_size: true,
                            file_type: true,
                            extension: true,
                            file_size_unit: true    
                        }
                    },
                    contact_sharing: {
                        select: {
                            contact_id: true,
                            shared_with_user_id: true,
                            permissions: true,
                            shared_with_user: { 
                                select: {
                                    email: true,
                                    name: true,
                                    role: true
                                }
                            }
                        }
                    },
                    deals: {
                        select: {
                            id: true,
                            title: true,
                            value_usd: true,
                            value_khr: true,
                            expected_close_date: true,
                            createdAt: true,
                            updatedAt: true,
                            stage_id: true, 
                            pipeline_stage: {
                                select: {
                                    id: true,
                                    name: true,
                                    color: true,
                                    probability: true
                                }
                            }
                        }
                    },
                    contact_history: {
                        orderBy: { id: 'desc' },
                        select: {
                            id: true,
                            action: true,
                            details: true,
                            createdAt: true,
                            user: {
                                select: {
                                    name: true
                                }
                            }
                        }
                    }
                }
            });

            const total = await prisma.contact.count({ where: contactWhere });
            const totalPages = Math.ceil(total / limit);

            this.sendResponse(res, {
                contact,
                paginations: {
                    currentPage: page,
                    total,
                    limit,
                    totalPages
                }
            });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    // CREATE CONTACTS
    public store = async (req: Request, res: Response) => {
        const files = req.files as Express.Multer.File[] || [];
        try {
            const contactData: TContact = req.body;
            if (!contactData.user_id) {
                this.sendError(res, { message: 'User ID is required.' }, 400);
                return;
            }

            let totalSizeBytes = files.reduce((sum, file) => sum + file.size, 0);
            const totalSizeGB = parseFloat((totalSizeBytes / (1024 ** 3)).toFixed(4));

            const client = await prisma.client.findUnique({ where: { id: Number(contactData.client_id) }, select: { limited_storage: true }});
            if (!client) {
                this.sendError(res, { message: 'Client not found.' }, 400);
                return;
            }

            const isUnlimitedStorage = client.limited_storage?.toLowerCase() === 'unlimited';
            const maxStorage = isUnlimitedStorage ? Infinity : parseFloat(client.limited_storage || '0');

            const findClientUsage = await prisma.client_Usage.findFirst({ where: { client_id: Number(contactData.client_id) },});
            const currentStorageUsage = parseFloat(findClientUsage?.storage_usage || '0');
            const remainingStorage = maxStorage - currentStorageUsage;

            if (!isUnlimitedStorage && totalSizeGB > remainingStorage) {
                this.sendError(res, { message: `Storage full. You can upload only ${remainingStorage.toFixed(2)} GB more.`}, 400);
                return;
            }

            const createdContact = await prisma.contact.create({
                data: {
                    domain: contactData.domain,
                    client_id: Number(contactData.client_id),
                    category_id: Number(contactData.category_id) || null,
                    user_id: Number(contactData.user_id),
                    role: contactData.role,
                    name: contactData.name,
                    email: contactData.email,
                    phone: contactData.phone,
                    company: contactData.company,
                    position: contactData.position,
                    address: contactData.address,
                    website: contactData.website,
                    notes: contactData.notes,
                    map_link: contactData.map_link,
                    is_shared: false,
                    is_archive: true
                },
            });

            for (const file of files) {
                const domainFolder = contactData.domain || "Unknow Domain";
                const s3Url = await uploadFileToS3(file, { folder: domainFolder });
                const ext = path.extname(file.originalname).toLowerCase().replace('.', '');
                const fileSizeGB = (file.size / (1024 ** 3)).toFixed(4);

                await prisma.contact_Attachments.create({
                    data: {
                        domain: contactData.domain,
                        client_id: Number(contactData.client_id),
                        contact_id: createdContact.id,
                        file_name: file.originalname,
                        file_url: s3Url,
                        file_size: fileSizeGB,
                        file_size_unit: 'GB',
                        file_type: file.mimetype,
                        extension: ext,
                    },
                });
            }

            // Update or create usage
            if (findClientUsage) {
                const updatedContactUsage = String(Number(findClientUsage.contact_usage || '0') + 1);
                const updatedStorageUsage = (currentStorageUsage + totalSizeGB).toFixed(4);

                await prisma.client_Usage.update({
                    where: { id: findClientUsage.id },
                    data: {
                        contact_usage: updatedContactUsage,
                        storage_usage: updatedStorageUsage,
                        updatedAt: new Date(),
                    },
                });

            } else {
                await prisma.client_Usage.create({
                    data: {
                        client_id: Number(contactData.client_id),
                        contact_usage: '1',
                        storage_usage: totalSizeGB.toString(),
                        type_storage: 'GB',
                    },
                });
            }
            this.sendResponse(res, { message: 'Contact created successfully.' }, 201);

        } catch (err) {
            this.sendError(res, err);
        }
    };

    // UPDATE CONTACTS
    public update = async (req: Request, res: Response) => {
        try {
            const contactId = Number(req.params.id);
            const contact: TContact = req.body;

            if (isNaN(contactId)) {
                this.sendError(res, { message: 'Contact ID is required.' }, 400);
                return;
            }

            const findContact = await prisma.contact.findUnique({
                where: { id: contactId },
                include: { contact_attachments: true },
            });

            if (!findContact) {
                this.sendError(res, { message: 'Contact not found.' }, 404);
                return;
            };

            // set event contact hostorry
            const historyLogs: any[] = [];

            if (findContact.name !== contact.name) {
                historyLogs.push({
                    contact_id: contactId,
                    user_id: Number(contact.user_id),
                    action: 'Edited Contact Name',
                    details: `Changed from "${findContact.name ?? '-'}" to "${contact.name ?? '-'}"`,
                });
            }
            if (findContact.phone !== contact.phone) {
                historyLogs.push({
                    contact_id: contactId,
                    user_id: Number(contact.user_id),
                    action: 'Edited Phone Number',
                    details: `Changed from "${findContact.phone ?? '-'}" to "${contact.phone ?? '-'}"`,
                });
            }
            if (findContact.email !== contact.email) {
                historyLogs.push({
                    contact_id: contactId,
                    user_id: Number(contact.user_id),
                    action: 'Edited Email',
                    details: `Changed from "${findContact.email}" to "${contact.email}"`,
                });
            }
            if (findContact.company !== contact.company) {
                historyLogs.push({
                    contact_id: contactId,
                    user_id: Number(contact.user_id),
                    action: 'Edited Company',
                    details: `Changed from "${findContact.company}" to "${contact.company}"`,
                });
            }
            if (findContact.position !== contact.position) {
                historyLogs.push({
                    contact_id: contactId,
                    user_id: Number(contact.user_id),
                    action: 'Edited Position',
                    details: `Changed from "${findContact.position}" to "${contact.position}"`,
                });
            }
            if (findContact.address !== contact.address) {
                historyLogs.push({
                    contact_id: contactId,
                    user_id: Number(contact.user_id),
                    action: 'Edited Address',
                    details: `Changed from "${findContact.address}" to "${contact.address}"`,
                });
            }
            if (findContact.website !== contact.website) {
                historyLogs.push({
                    contact_id: contactId,
                    user_id: Number(contact.user_id),
                    action: 'Edited Website',
                    details: `Changed from "${findContact.website}" to "${contact.website}"`,
                });
            }
            if (findContact.notes !== contact.notes) {
                historyLogs.push({
                    contact_id: contactId,
                    user_id: Number(contact.user_id),
                    action: 'Edited Notes',
                    details: `Changed from "${findContact.notes}" to "${contact.notes}"`,
                });
            }
            if (findContact.map_link !== contact.map_link) {
                historyLogs.push({
                    contact_id: contactId,
                    user_id: Number(contact.user_id),
                    action: 'Edited Map Link',
                    details: `Changed from "${findContact.map_link}" to "${contact.map_link}"`,
                });
            }
            // end event contact hostorry

            // Update contact info
            await prisma.contact.update({
                where: { id: contactId },
                data: {
                    client_id: Number(contact.client_id),
                    domain: contact.domain,
                    name: contact.name,
                    email: contact.email,
                    phone: contact.phone,
                    company: contact.company,
                    position: contact.position,
                    category_id: contact.category_id ? Number(contact.category_id) : null,
                    address: contact.address,
                    website: contact.website,
                    notes: contact.notes,
                    map_link: contact.map_link,
                    updatedAt: new Date(),
                },
            });

            // push event contact history
            if (historyLogs.length > 0) {
                await prisma.contact_History.createMany({ data: historyLogs });
            }

            if (req.files && Array.isArray(req.files)) {
                const files = req.files as Express.Multer.File[];

                const client = await prisma.client.findUnique({
                    where: { id: Number(contact.client_id) },
                    select: { limited_storage: true },
                });

                if (!client) {
                    this.sendError(res, { message: 'Client not found.' }, 400);
                    return;
                }

                const isUnlimitedStorage = client.limited_storage?.toLowerCase() === 'unlimited';
                const maxStorage = isUnlimitedStorage ? Infinity : parseFloat(client.limited_storage || '0');

                const clientUsage = await prisma.client_Usage.findFirst({
                    where: { client_id: Number(contact.client_id) },
                });

                const currentUsageGB = parseFloat(clientUsage?.storage_usage || '0');

                // Old attachments total size
                const oldSizeGB = findContact.contact_attachments.reduce((sum, a) => {
                    return sum + parseFloat(a.file_size || '0');
                }, 0);

                // New files total size in bytes and GB
                let newSizeBytes = 0;
                for (const file of files) newSizeBytes += file.size;
                const newSizeGB = parseFloat((newSizeBytes / (1024 ** 3)).toFixed(4));

                // Calculate the new total usage after update
                const projectedUsage = currentUsageGB - oldSizeGB + newSizeGB;

                if (!isUnlimitedStorage && projectedUsage > maxStorage) {
                    const remaining = (maxStorage - currentUsageGB + oldSizeGB).toFixed(2);
                    this.sendError(res, { message: `Storage full. You can only upload ${remaining} GB more.`}, 400);
                    return;
                }

                // Delete old attachments from DB and S3
                await prisma.contact_Attachments.deleteMany({ where: { contact_id: contactId } });
                for (const attachment of findContact.contact_attachments) {
                    if (attachment.file_url) {
                        await deletedFileFromS3(attachment.file_url);
                    }
                }

                // Upload new files
                for (const file of files) {
                    const domainFolder = contact.domain || "Unknow Domain";
                    const s3Url = await uploadFileToS3(file, { folder: domainFolder });
                    const ext = path.extname(file.originalname).toLowerCase().replace('.', '');
                    await prisma.contact_Attachments.create({
                        data: {
                            client_id: Number(contact.client_id),
                            domain: contact.domain,
                            contact_id: contactId,
                            file_name: file.originalname,
                            file_url: s3Url,
                            file_size: (file.size / (1024 ** 3)).toFixed(4),
                            file_size_unit: 'GB',
                            file_type: file.mimetype,
                            extension: ext,
                        },
                    });
                }

                // Update client usage
                if (clientUsage) {
                    await prisma.client_Usage.update({
                        where: { id: clientUsage.id },
                        data: {
                            storage_usage: projectedUsage.toFixed(4),
                            updatedAt: new Date(),
                        },
                    });
                }
            }
            this.sendResponse(res, { message: 'Contact updated successfully.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public delete = async (req: Request, res: Response) => {
        try {
            const contactId = Number(req.params.id);
            const deletedBy = req.body.deleted_by;

            if (isNaN(contactId)) {
                this.sendError(res, { message: 'Contact ID is required.' }, 400);
                return;
            }

            const findContact = await prisma.contact.findUnique({
                where: { id: contactId },
                include: { contact_attachments: true },
            });

            if (!findContact) {
                this.sendError(res, { message: 'Contact not found.' }, 404);
                return;
            }

            const clientId = findContact.client_id;
            let totalDeletedSizeGB = 0;

            // --- Delete files from S3 ---
            for (const attachment of findContact.contact_attachments) {
                const fileUrl = attachment.file_url;
                const fileSize = parseFloat(attachment.file_size || '0');
                if (fileUrl) {
                    try {
                        await deletedFileFromS3(fileUrl);
                        totalDeletedSizeGB += fileSize;
                    } catch (err) {
                        console.warn(`Failed to delete file from S3: ${fileUrl}`, err);
                    }
                }
            }
            // --- Delete attachment records from DB ---
            await prisma.contact_Attachments.deleteMany({ where: { contact_id: contactId }});

            // --- Update client storage usage ---
            if (clientId && totalDeletedSizeGB > 0) {
                const findClientUsage = await prisma.client_Usage.findFirst({ where: { client_id: clientId } });
                if (findClientUsage) {
                    const currentUsage = parseFloat(findClientUsage.storage_usage || '0');
                    const newUsage = Math.max(currentUsage - totalDeletedSizeGB, 0); // prevent negative
                    await prisma.client_Usage.update({
                        where: { id: findClientUsage.id },
                        data: {
                            storage_usage: newUsage.toFixed(4),
                            updatedAt: new Date(),
                        },
                    });
                }
            }
            // --- Mark contact as deleted ---
            await prisma.contact.delete({ where: { id: contactId }});
            this.sendResponse(res, { message: 'Contact and attachments deleted successfully.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public import = async (req: Request, res: Response) => {
        try {
            const { user_id, role, client_id, domain } = req.body;
            let contacts: TContact[] = [];

            // Parse contacts safely
            if (typeof req.body.contacts === 'string') {
                contacts = JSON.parse(req.body.contacts);
            } else if (Array.isArray(req.body.contacts)) {
                contacts = req.body.contacts;
            } else {
                this.sendError(res, { message: 'Contacts must be a JSON string or array.' });
                return;
            }

            // Get categories and build map
            const categories = await prisma.contact_Categories.findMany();
            const categoryMap = new Map(categories.filter(c => c.name != null).map(c => [c.name!.toLowerCase(), c.id]));
            const enrichedContacts = [];

            for (const contact of contacts) {
                const categoryName = (contact.category || '').trim().toLowerCase();
                if (!categoryName) {
                    this.sendError(res, { message: 'Category is required for all contacts.' });
                    return;
                }
                let category_id = categoryMap.get(categoryName);

                if (!category_id) {
                    const newCategory = await prisma.contact_Categories.create({
                        data: {
                            name: contact.category,
                            user_id,
                            role,
                            client_id,
                            domain,
                            
                        },
                    });
                    category_id = newCategory.id;
                    categoryMap.set(categoryName, category_id);
                }

                const { category, ...rest } = contact;
                enrichedContacts.push({
                    ...rest,
                    user_id,
                    role,
                    category_id,
                    client_id,
                    domain,
                    is_archive: true,
                });
            }

            // Prepare sets for existing emails and phones to avoid duplicates
            const emailsToCheck = enrichedContacts.map(c => (c.email ?? '').toLowerCase());
            const phonesToCheck = enrichedContacts.map(c => (c.phone ?? '').trim());

            const existingContacts = await prisma.contact.findMany({
                where: {
                    domain,
                    OR: [
                        { email: { in: emailsToCheck } },
                        { phone: { in: phonesToCheck } }
                    ],
                    deletedAt: null,
                },
                select: { email: true, phone: true },
            });

            const existingEmails = new Set(existingContacts.map(c => (c.email ?? '').toLowerCase()));
            const existingPhones = new Set(existingContacts.map(c => (c.phone ?? '').trim()));

            // Filter out duplicates
            const contactsToInsert = enrichedContacts.filter(
                c => !existingEmails.has((c.email ?? '').toLowerCase()) && !existingPhones.has((c.phone ?? '').trim())
            );

            if (contactsToInsert.length === 0) {
                this.sendResponse(res, { message: 'No new contacts to import. All emails or phone numbers already exist.' }, 201);
                return;
            }

            // client contact limit
            const client = await prisma.client.findUnique({ where: { id: client_id }, select: { limited_contact: true }});
            if (!client) {
                this.sendError(res, { message: 'Client not found.' });
                return;
            }

            const isUnlimited = client.limited_contact?.toLowerCase() === 'unlimited';
            const contactLimit = isUnlimited ? Infinity : parseInt(client.limited_contact || '0', 10);
            const currentContactCount = await prisma.contact.count({ where: { client_id, deletedAt: null }});

            const remainingCapacity = contactLimit - currentContactCount;
            if (!isUnlimited && contactsToInsert.length > remainingCapacity) {
                this.sendError(res, { message: `Contact import exceeds the limit. You can only add ${remainingCapacity} more contact(s).`}, 400);
                return;
            }

            // Insert new contacts
            await prisma.contact.createMany({ data: contactsToInsert, skipDuplicates: true });

            const findClientUsage = await prisma.client_Usage.findFirst({ where: { client_id } });
            if (findClientUsage) {
                // Increment contact_usage by number of contacts inserted
                const updatedContactUsage = String(Number(findClientUsage.contact_usage || '0') + contactsToInsert.length);

                await prisma.client_Usage.update({
                    where: { id: findClientUsage.id },
                    data: {
                        contact_usage: updatedContactUsage,
                        updatedAt: new Date(),
                    },
                });
            } else {
                // Create usage record if missing
                await prisma.client_Usage.create({
                    data: {
                        client_id,
                        contact_usage: contactsToInsert.length.toString(),
                        storage_usage: '0',
                        type_storage: 'GB',
                        createdAt: new Date(),
                        updatedAt: new Date(),
                    },
                });
            }

            this.sendResponse(res, { message: `Contacts imported successfully. ${contactsToInsert.length} new contact(s) added.` }, 201);

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public export = async (req: Request, res: Response) => {
        try {
            const userId = Number(req.params.id);
            if (isNaN(userId)) {
                this.sendResponse(res, { message: 'Invalid user ID.' }, 400);
            }

            const findUser = await prisma.users.findUnique({
                where: { id: userId },
                select: { id: true, role: true }
            });

            if (!findUser) {
                this.sendResponse(res, { message: 'User not found.' }, 404);
            };

            const whereClause = {
                ...(findUser!.role !== 'admin' ? { user_id: userId } : {}),
                deletedAt: null // exclude soft-deleted contacts
            };

            const data = await prisma.contact.findMany({
                where: whereClause,
                select: {
                    name: true,
                    email: true,
                    phone: true,
                    company: true,
                    position: true,
                    website: true,
                    address: true,
                    map_link: true,
                    notes: true,
                    contact_category: {
                        select: {
                            name: true
                        }
                    }
                }
            });
            this.sendResponse(res, data);

        } catch (err) {
            this.sendError(res, err);
        }
    };

    // contact sharing
    public share = async (req: Request, res: Response) => {
        try {
            const { user_id, contact_id, emails, permissions, client_id, domain } 
                : { user_id: number; contact_id: number; emails: string[]; permissions?: string; client_id: number, domain?: string } = req.body;

            // Validate input
            if (!user_id || !contact_id || !emails || !Array.isArray(emails) || emails.length === 0 || !permissions) {
                this.sendError(res, { message: 'Invalid sharing data.' }, 400);
                return;
            }

            const contact = await prisma.contact.findFirst({ where: { id: contact_id, user_id: user_id, domain: domain }});
            if (!contact) {
                this.sendError(res, { message: 'Contact not found or unauthorized.' }, 404);
                return;
            }

            // Filter users by email AND domain
            const targetUsers = await prisma.users.findMany({ 
                where: { 
                    email: { in: emails },
                    domain: domain,
                }, 
                select: { id: true, email: true }
            });

            // Determine which emails were not found
            const foundEmails = targetUsers.map(u => u.email);
            const notFoundEmails = emails.filter(email => !foundEmails.includes(email));

            if (notFoundEmails.length > 0) {
                const message = `The following email(s) do not exist in the system or are not part of the domain: ${notFoundEmails.join(", ")}. Please create user accounts before sharing.`;
                this.sendError(res, { message, notFound: notFoundEmails }, 400);
                return;
            }

            // Send socket notifications & DB records
            for (const user of targetUsers) {
                const socketId = GlobalSocketServer.getConnectedSocketByEmail(user.email);

                if (socketId) {
                    GlobalSocketServer.getIO().to(socketId).emit('notification', {
                        message: `Contact "${contact.name}" has been shared with you.`,
                        timestamp: new Date(),
                    });
                }

                await prisma.notifications.create({
                    data: {
                        domain: domain,
                        user_id: user.id,
                        email: user.email,
                        message: `Contact "${contact.name}" has been shared with you.`,
                        createdAt: new Date(),
                        updatedAt: new Date(),
                    }
                });
            }

            // Share contact
            for (const user of targetUsers) {
                const existing = await prisma.contact_Sharing.findFirst({
                    where: {
                        contact_id: contact_id,
                        shared_with_user_id: user.id,
                        domain: domain
                    }
                });

                if (!existing) {
                    await prisma.contact_Sharing.create({
                        data: {
                            contact_id,
                            shared_with_user_id: user.id,
                            permissions,
                            client_id,
                            domain
                        }
                    });
                }
            }

            // Mark contact as shared
            await prisma.contact.update({ where: { id: contact_id }, data: { is_shared: true }});
            this.sendResponse(res, { message: 'Contact shared successfully.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    // notifications 
    public notifications = async (req: Request, res: Response) => {
        try {
            const Notification: TNotification = req.body;
            const domain = req.query.domain?.toString();

            if (!Notification.email) {
                this.sendError(res, { message: 'Email is required to fetch notifications.' }, 400);
                return;
            }
            const normalizedEmail = Notification.email.toLowerCase();

            const user = await prisma.users.findFirst({
                where: {
                    email: normalizedEmail,
                    ...(domain ? { domain } : {})
                }
            });

            if (!user) {
                this.sendError(res, { message: 'User not found.' }, 404);
                return;
            }

            const notifications = await prisma.notifications.findMany({
                where: {
                    user_id: user.id,
                    email: normalizedEmail,
                    ...(domain ? { domain } : {})
                },
                orderBy: { createdAt: 'desc' }
            });
            const count = notifications.length;
            this.sendResponse(res, { notifications, count });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    //update contact sharing
    public updateContactShare = async (req: Request, res: Response) => {
        try {
            const { user_id, contact_id, emails, permissions }: { user_id: number; contact_id: number; emails: string[]; permissions?: string } = req.body;
            if (!user_id || !contact_id || !Array.isArray(emails)) {
                this.sendError(res, { message: 'Invalid sharing data.' }, 404);
                return;
            }

            const contact = await prisma.contact.findFirst({ where: { id: contact_id, user_id } });
            if (!contact) {
                this.sendError(res, { message: 'Contact can not shared.' }, 404);
                return;
            }

            //Empty emails = remove all shares and mark as not shared
            if (emails.length === 0) {
                await prisma.contact_Sharing.deleteMany({ where: { contact_id } });
                await prisma.contact.update({ where: { id: contact_id }, data: { is_shared: false } });

                this.sendResponse(res, { message: 'All shares removed. Contact is no longer shared.' });
                return;
            }

            // Emails provided = validate and update
            if (!permissions) {
                this.sendError(res, { message: 'Permissions are required for sharing.' }, 400);
                return;
            }
            const targetUsers = await prisma.users.findMany({
                where: { email: { in: emails } },
                select: { id: true, email: true },
            });

            const foundEmails = targetUsers.map(u => u.email);
            const notFoundEmails = emails.filter(email => !foundEmails.includes(email));
            if (notFoundEmails.length > 0) {
                const message = `The following email(s) do not exist in the system: ${notFoundEmails.join(", ")}.`;
                this.sendError(res, { message, notFound: notFoundEmails }, 400);
                return;
            }
            await prisma.contact_Sharing.deleteMany({ where: { contact_id } });

            for (const user of targetUsers) {
                await prisma.contact_Sharing.create({
                    data: {
                        contact_id,
                        shared_with_user_id: user.id,
                        permissions,
                    },
                });
            }
            await prisma.contact.update({ where: { id: contact_id }, data: { is_shared: true } });
            this.sendResponse(res, { message: 'Sharing updated successful.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public markAll = async (req: Request, res: Response) => {
        try {
            const markall: TNotification = req.body;
            if (!markall.user_id || !markall.email) {
                this.sendResponse(res, { message: 'user_id and email are required' }, 400);
                return;
            };
            await prisma.notifications.deleteMany({ where: { user_id: markall.user_id, email: markall.email }});
            this.sendResponse(res, { message: 'Remove notifications successfull.'});

        } catch (err) {
            this.sendError(res, err)
        }
    };

    public team = async (req: Request, res: Response) => {
        try {
            const userId = Number(req.params.id);
            const domain = req.query.domain as string;

            if (isNaN(userId)) {
                this.sendError(res, { message: 'Invalid user ID.' });
                return;
            }

            const teams = await prisma.users.findMany({
                where: {
                    domain: domain,
                    NOT: {
                        id: userId,
                    },
                },
                select: {
                    id: true,
                    domain: true,
                    name: true,
                    email: true,
                },
            });
            this.sendResponse(res, teams);

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public archiveContact = async (req: Request, res: Response) => {
        try {
            const contactId = Number(req.params.id);
            if (isNaN(contactId)) {
                this.sendError(res, { message: 'Invalid Contact Id.' }, 400);
                return;
            }

            await prisma.contact.update({
                where: { id: contactId },
                data: {
                    is_archive: false
                }
            });
            this.sendResponse(res, { message: 'Archive contact successfully.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public viewArchiveContact = async (req: Request, res: Response) => {
       try {
            const findId = Number(req.params.id);
            const page = Number(req.query.page) || PAGINATION.DEFAULT_PAGE;
            const limit = Number(req.query.limit) || PAGINATION.DEFAULT_LIMIT;
            const skip = (page - 1) * limit;
            const search = (req.query.search as string || '').toLowerCase();
            const domain = req.query.domain as string | undefined;

            if (isNaN(findId)) {
                this.sendResponse(res, { message: 'Invalid user ID.' }, 400);
                return;
            }

            const findUser = await prisma.users.findUnique({
                where: { id: findId },
                select: { id: true, role: true }
            });

            if (!findUser) {
                this.sendResponse(res, { message: 'User not found.' }, 404);
                return;
            }

            // let contactWhere: any;
            let contactWhere: any = { is_archive: false };
            if (findUser.role !== 'admin') {
                contactWhere = {
                    AND: [
                        contactWhere,
                        {
                            OR: [
                                { user_id: findId },
                                {
                                    is_shared: true,
                                    contact_sharing: {
                                        some: {
                                            shared_with_user_id: findId
                                        }
                                    }
                                }
                            ]
                        }
                    ]
                };
            }

            // Apply domain filter if provided
            if (domain) {
                contactWhere = {
                    AND: [
                        contactWhere,
                        { domain: domain }
                    ]
                };
            }

            if (search) {
                contactWhere = {
                    AND: [
                        contactWhere,
                        {
                            OR: [
                                { name: { contains: search }},
                                { email: { contains: search }}
                            ]
                        }
                    ]
                };
            }

            const contact = await prisma.contact.findMany({
                where: contactWhere,
                skip,
                take: limit,
                orderBy: { id: 'desc' },
                select: {
                    id: true,
                    user_id: true,
                    name: true,
                    email: true,
                    company: true,
                    position: true,
                    phone: true,
                    category_id: true,
                    is_shared: true,
                    website: true,
                    address: true,
                    notes: true,
                    map_link: true,
                    user: {
                        select: {
                            id: true,
                            name: true
                        }
                    },
                    contact_category: {
                        select: {
                            id: true,
                            name: true,
                            color: true
                        }
                    },

                }
            });

            const total = await prisma.contact.count({ where: contactWhere });
            const totalPages = Math.ceil(total / limit);

            this.sendResponse(res, {
                contact,
                paginations: {
                    currentPage: page,
                    total,
                    limit,
                    totalPages
                }
            });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public restoreArchiveContact = async (req: Request, res: Response) => {
        try {
            const contactId = Number(req.params.id);
            if (isNaN(contactId)) {
                this.sendError(res, { message: 'Invalid Contact Id.' }, 400);
                return;
            }

            await prisma.contact.update({
                where: { id: contactId },
                data: {
                    is_archive: true
                }
            });
            this.sendResponse(res, { message: 'Restore archive contact successfully.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

}
 
export default new ContactController();