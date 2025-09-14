import { Request, Response } from "express";
import AdminController from "../AdminController";
import prisma from "../../config/prismaClient";
import { TProductCategories, TProduct } from "../../types";
import { uploadFileToS3, deletedFileFromS3 } from "../../aws/file.service";
import path from 'path';
import { PAGINATION } from "../../enums/Pagination";

class ProductController extends AdminController {
    
    public createCategory = async (req: Request, res: Response) => {
        try {
            const categories: TProductCategories = req.body;
            if (!categories.user_id) {
                this.sendError(res, { message: 'User ID is required.' }, 400);
                return;
            };

            await prisma.product_Categories.create({
                data: {
                    domain: categories.domain,
                    client_id: Number(categories.client_id),
                    user_id: categories.user_id,
                    name: categories.name,
                    description: categories.description
                },
            });
            this.sendResponse(res, { message: 'Product categories create successfull.' })

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public getCategory = async (req: Request, res: Response) => {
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

            const data = await prisma.product_Categories.findMany({
                where: whereClause,
                select: {
                    id: true,
                    user_id: true,
                    name: true,
                    description: true,
                    _count: {
                        select: {
                            product: true
                        }
                    }
                }, orderBy: { id: 'desc' }
            });
            this.sendResponse(res, data);

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public updateCategory = async (req: Request, res: Response) => {
        try {
            const cat_id = Number(req.params.id);
            const categories = req.body;

            if (isNaN(cat_id)) {
                this.sendError(res, { message: 'Category Id is required.' }, 400)
                return;
            };
            const findCat = await prisma.product_Categories.findUnique({ where: { id: cat_id }});
            if (!findCat) {
                this.sendError(res, { message: 'Category not found.' });
                return;
            };
            await prisma.product_Categories.update({
                where: { id: cat_id },
                data: {
                    name: categories.name,
                    description: categories.description
                }
            });
            this.sendResponse(res, { message: 'Category updated successful.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public deleteCategory = async (req: Request, res: Response) => {
        try {
            const cat_id = Number(req.params.id);

            if (isNaN(cat_id)) {
                this.sendError(res, { message: 'Category Id is required.' }, 400)
                return;
            };
            await prisma.product_Categories.delete({ where: { id: cat_id }});
            this.sendResponse(res, { message: 'Category deleted successful.' })

        } catch (err) {
            this.sendError(res, err);
        }
    };

    // HANDLE GET PRODUCT 
    public index = async (req: Request, res: Response) => {
        try {
            const findId = Number(req.params.id);
            const page = Number(req.query.page) || PAGINATION.DEFAULT_PAGE;
            const limit = Number(req.query.limit) || PAGINATION.DEFAULT_LIMIT;
            const skip = (page - 1) * limit;
            const search = (req.query.search as string || '').toLowerCase();
            const domain = req.query.domain;

            if (isNaN(findId)) {
                this.sendResponse(res, { message: 'Invalid user ID.'}, 400);
                return;
            }

            const findUser = await prisma.users.findUnique({
                where: { id: findId }, select: { id: true, role: true }
            });

            if (!findUser) {
                this.sendResponse(res, { message:  'User not found.' });
                return;
            }

            let productWhere: any = { is_archive: true };
            if (findUser.role !== 'admin') {
                productWhere.user_id = findId;
            }

            if (domain) {
                productWhere = {
                    AND: [
                        productWhere,
                        { domain: domain }
                    ]
                };
            }

            // Add search filter if any
            if (search) {
                productWhere = {
                    AND: [
                        productWhere,
                        {
                            OR: [
                                { name: { contains: search } },
                            ]
                        }
                    ]
                };
            }

            const product = await prisma.product.findMany({
                where: productWhere,
                skip,
                take: limit,
                orderBy: { id: 'desc' },
                select: {
                    id: true,
                    name: true,
                    category_id: true,
                    user_id: true,
                    role: true,
                    price_usd: true,
                    price_khr: true,
                    description: true,
                    status: true,
                    link: true,
                    user: {
                        select: {
                            id: true,
                            name: true,
                        }
                    },
                    category: {
                        select: {
                            id: true,
                            name: true,
                        }
                    },
                    attachments: {
                        select: {
                            id: true,
                            product_id: true,
                            file_name: true,
                            file_url: true,
                            file_size: true,
                            file_type: true,
                            extention: true,
                            external_link: true
                        }
                    },
                    thumbnails: {
                        select: {
                            id: true,
                            thumbnail: true,
                            thumbnail_size: true,
                            thumbnail_size_unit: true
                        }
                    }
                    
                }
            });
            const total = await prisma.product.count({ where: productWhere });
            const totalPages = Math.ceil(total / limit);

            this.sendResponse(res, { 
                product,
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

    // HANDLE CREATE PRODUCT
    public store = async (req: Request, res: Response) => {
        try {
            const product: TProduct = req.body;
            const priceUsd = product.price_usd ? parseFloat(String(product.price_usd)) : 0;
            const priceKhr = product.price_khr ? parseInt(String(product.price_khr), 10) : 0;
            const categoryId = product.category_id ? parseInt(String(product.category_id), 10) : null;
            const userId = product.user_id ? parseInt(String(product.user_id), 10) : null;
            const clientId = Number(product.client_id);

            // --- Files ---
            const attachmentFiles: Express.Multer.File[] = (req.files as any)?.attachments || [];
            const thumbnailFiles: Express.Multer.File[] = (req.files as any)?.thumbnails || [];

            // --- Get client storage limit and usage ---
            const client = await prisma.client.findUnique({ where: { id: clientId } });
            const isUnlimitedStorage = client?.limited_storage?.toLowerCase() === 'unlimited';
            const maxStorage = isUnlimitedStorage ? Infinity : parseFloat(client?.limited_storage || '0');

            const findClientUsage = await prisma.client_Usage.findFirst({ where: { client_id: clientId } });
            let currentStorageUsage = parseFloat(findClientUsage?.storage_usage || '0');

            // --- Check attachments + thumbnail size ---
            const totalUploadSizeGB = [...attachmentFiles, ...thumbnailFiles].reduce((sum, f) => sum + f.size / (1024 ** 3), 0);
            if (!isUnlimitedStorage && totalUploadSizeGB > maxStorage - currentStorageUsage) {
                const remainingStorage = maxStorage - currentStorageUsage;
                this.sendError(res, { message: `Storage full. You can upload only ${remainingStorage.toFixed(2)} GB more.` }, 400);
                return;
            }

            // --- Create product ---
            const createdProduct = await prisma.product.create({
                data: {
                    domain: product.domain,
                    client_id: clientId,
                    category_id: categoryId,
                    user_id: userId,
                    role: product.role,
                    price_usd: priceUsd,
                    price_khr: priceKhr,
                    name: product.name,
                    description: product.description,
                    link: product.link,
                    status: product.status,
                    is_archive: true
                },
            });

            const domainFolder = product.domain || "Unknown Domain";

            // --- Upload attachments ---
            for (const file of attachmentFiles) {
                const fileSizeGB = parseFloat((file.size / (1024 ** 3)).toFixed(4));
                const s3Url = await uploadFileToS3(file, { folder: domainFolder });
                const ext = path.extname(file.originalname);

                await prisma.product_Attachments.create({
                    data: {
                        domain: product.domain,
                        client_id: clientId,
                        product_id: createdProduct.id,
                        file_name: file.originalname,
                        file_url: s3Url,
                        file_size: fileSizeGB.toString(),
                        file_size_unit: 'GB',
                        file_type: file.mimetype,
                        extention: ext,
                        external_link: product.external_link,
                    },
                });

                currentStorageUsage += fileSizeGB;
            }

            // --- Upload thumbnail ---
            for (const file of thumbnailFiles) {
                const fileSizeGB = parseFloat((file.size / (1024 ** 3)).toFixed(4));
                const thumbnailUrl = await uploadFileToS3(file, { folder: domainFolder });
                const ext = path.extname(file.originalname);

                await prisma.product_Thumbnail.create({
                    data: {
                        domain: createdProduct.domain,
                        client_id: clientId,
                        product_id: createdProduct.id,
                        thumbnail: thumbnailUrl,
                        thumbnail_size: fileSizeGB.toString(),
                        thumbnail_size_unit: "GB",
                        thumbnail_type: file.mimetype,
                        extention: ext,
                    },
                });

                currentStorageUsage += fileSizeGB;
            }

            // --- Update or create Client_Usage ---
            if (!isUnlimitedStorage) {
                if (findClientUsage) {
                    await prisma.client_Usage.update({
                        where: { id: findClientUsage.id },
                        data: { storage_usage: currentStorageUsage.toFixed(4), updatedAt: new Date() },
                    });
                } else {
                    await prisma.client_Usage.create({
                        data: { client_id: clientId, storage_usage: currentStorageUsage.toFixed(4), type_storage: 'GB' },
                    });
                }
            }
            this.sendResponse(res, { message: 'Product created successfully.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    // HANDLE UPDATE PRODUCT
    public update = async (req: Request, res: Response) => {
        try {
            const product: TProduct = req.body;
            const productId = Number(req.params.id);

            if (isNaN(productId)) {
                this.sendError(res, { message: 'Product ID is required.' }, 400);
                return;
            }

            // Fetch product including attachments & thumbnails
            const findProduct = await prisma.product.findUnique({ where: { id: productId }, include: { attachments: true, thumbnails: true }});
            if (!findProduct) {
                this.sendError(res, { message: 'Product not found.' }, 404);
                return;
            }

            // Handle Multer files
            const filesObj = req.files as { [fieldname: string]: Express.Multer.File[] };
            const thumbnailFiles = filesObj?.thumbnails || [];
            const attachmentFiles = filesObj?.attachments || [];

            // --- Update basic product fields ---
            await prisma.product.update({
                where: { id: productId },
                data: {
                    name: product.name,
                    description: product.description,
                    price_khr: Number(product.price_khr),
                    price_usd: Number(product.price_usd),
                    category_id: Number(product.category_id),
                    link: product.link,
                    status: product.status,
                    updatedAt: new Date(),
                },
            });

            const clientId = Number(product.client_id);
            if (isNaN(clientId)) {
                this.sendError(res, { message: 'Client ID is required.' }, 400);
                return;
            }

            const client = await prisma.client.findUnique({ where: { id: clientId }, select: { limited_storage: true }});
            if (!client) {
                this.sendError(res, { message: 'Client not found.' }, 400);
                return;
            }

            const isUnlimitedStorage = client.limited_storage?.toLowerCase() === 'unlimited';
            const maxStorage = isUnlimitedStorage ? Infinity : parseFloat(client.limited_storage || '0');

            const clientUsage = await prisma.client_Usage.findFirst({ where: { client_id: clientId } });
            let currentUsageGB = parseFloat(clientUsage?.storage_usage || '0');

            // --- Handle attachments ---
            if (attachmentFiles.length > 0) {
                const oldAttachmentsSize = findProduct.attachments.reduce((sum, a) => sum + parseFloat(a.file_size || '0'), 0);
                const newAttachmentsSize = attachmentFiles.reduce((sum, f) => sum + f.size / (1024 ** 3), 0);
                const projectedUsage = currentUsageGB - oldAttachmentsSize + newAttachmentsSize;

                if (!isUnlimitedStorage && projectedUsage > maxStorage) {
                    const remaining = (maxStorage - currentUsageGB + oldAttachmentsSize).toFixed(2);
                    this.sendError(res, { message: `Storage full. You can only upload ${remaining} GB more.` }, 400);
                    return;
                }

                // Delete old attachments from S3
                for (const attachment of findProduct.attachments) {
                    if (attachment.file_url) await deletedFileFromS3(attachment.file_url);
                }

                // Upload new attachments
                for (const file of attachmentFiles) {
                    const s3Url = await uploadFileToS3(file, { folder: product.domain || 'Unknown Domain' });
                    const ext = path.extname(file.originalname).replace('.', '');
                    await prisma.product_Attachments.create({
                        data: {
                            product_id: productId,
                            file_name: file.originalname,
                            file_url: s3Url,
                            file_size: (file.size / (1024 ** 3)).toFixed(4), // GB
                            file_type: file.mimetype,
                            extention: ext,
                            external_link: product.external_link?.trim() || null,
                        },
                    });
                }

                currentUsageGB = projectedUsage;
            }

            // --- Handle thumbnails ---
            if (thumbnailFiles.length > 0) {
                // Upload new thumbnails
                for (const file of thumbnailFiles) {
                    const s3Url = await uploadFileToS3(file, { folder: product.domain || 'Unknown Domain' });
                    await prisma.product_Thumbnail.create({
                        data: {
                            product_id: productId,
                            client_id: clientId,
                            thumbnail: s3Url,
                            thumbnail_size: (file.size / (1024 ** 3)).toFixed(4),
                            thumbnail_type: file.mimetype,
                            extention: path.extname(file.originalname).replace('.', ''),
                            thumbnail_size_unit: 'GB',
                            
                        },
                    });
                    currentUsageGB += file.size / (1024 ** 3);
                }
            }

            // --- Update client storage ---
            if (!isUnlimitedStorage) {
                if (clientUsage) {
                    await prisma.client_Usage.update({
                        where: { id: clientUsage.id },
                        data: { storage_usage: currentUsageGB.toFixed(4), updatedAt: new Date() },
                    });
                } else {
                    await prisma.client_Usage.create({
                        data: { client_id: clientId, storage_usage: currentUsageGB.toFixed(4), type_storage: 'GB' },
                    });
                }
            }
            this.sendResponse(res, { message: 'Product updated successfully.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    // HANDLE DELETE PRODUCT
    public delete = async (req: Request, res: Response) => {
        try {
            const productId = Number(req.params.id);

            if (isNaN(productId)) {
                this.sendError(res, { message: 'Product ID is required.' }, 400);
                return;
            }

            // Fetch product with attachments & thumbnails
            const findProduct = await prisma.product.findUnique({
                where: { id: productId },
                include: { attachments: true, thumbnails: true }
            });

            if (!findProduct) {
                this.sendError(res, { message: 'Product not found.' }, 404);
                return;
            }

            const clientId = findProduct.client_id;
            const clientUsage = await prisma.client_Usage.findFirst({ where: { client_id: clientId } });
            let currentUsageGB = parseFloat(clientUsage?.storage_usage || '0');

            // --- Calculate size of all attachments & thumbnails ---
            const attachmentsSize = findProduct.attachments.reduce((sum, a) => sum + parseFloat(a.file_size || '0'), 0);
            const thumbnailsSize = findProduct.thumbnails.reduce((sum, t) => sum + parseFloat(t.thumbnail_size || '0'), 0);
            const totalRemovedSize = attachmentsSize + thumbnailsSize;

            // --- Delete files from S3 ---
            for (const att of findProduct.attachments) {
                if (att.file_url) await deletedFileFromS3(att.file_url);
            }
            for (const thumb of findProduct.thumbnails) {
                if (thumb.thumbnail) await deletedFileFromS3(thumb.thumbnail);
            }

            await prisma.product_Attachments.deleteMany({ where: { product_id: productId } });
            await prisma.product_Thumbnail.deleteMany({ where: { product_id: productId } });
            await prisma.product.delete({ where: { id: productId }});

            // --- Update client storage usage ---
            if (clientUsage) {
                const newUsage = Math.max(currentUsageGB - totalRemovedSize, 0);
                await prisma.client_Usage.update({
                    where: { id: clientUsage.id },
                    data: {
                        storage_usage: newUsage.toFixed(4),
                        updatedAt: new Date()
                    }
                });
            }
            this.sendResponse(res, { message: 'Product has been remove successful.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    // HANDLE DELETE FILE ATTACHMENT
    public deleteAttachment = async (req: Request, res: Response) => {
        try {
            const AttachmentId = Number(req.params.id);
            if (isNaN(AttachmentId)) {
                this.sendError(res, { message: 'Invalid Attachment Id.' }, 400);
                return;
            }

            const attachment = await prisma.product_Attachments.findUnique({
                where: { id: AttachmentId },
                include: {
                    product: { select: { client_id: true } }
                }
            });

            if (!attachment) {
                this.sendError(res, { message: 'Attachment not found.' }, 404);
                return;
            }

            const clientId = attachment.product?.client_id;
            if (!clientId) {
                this.sendError(res, { message: 'Client not found for this attachment.' }, 404);
                return;
            }

            if (attachment.file_url) {
                await deletedFileFromS3(attachment.file_url);
            }

            await prisma.product_Attachments.delete({
                where: { id: AttachmentId }
            });

            const clientUsage = await prisma.client_Usage.findFirst({ where: { client_id: clientId } });
            if (clientUsage) {
                const currentUsage = parseFloat(clientUsage.storage_usage || '0');
                const fileSize = parseFloat(attachment.file_size || '0');
                const newUsage = Math.max(currentUsage - fileSize, 0);

                await prisma.client_Usage.update({
                    where: { id: clientUsage.id },
                    data: {
                        storage_usage: newUsage.toFixed(4),
                        updatedAt: new Date()
                    }
                });
            }
            this.sendResponse(res, { message: 'Attachment removed successfully.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public removeThumbnail = async (req: Request, res: Response) => {
          try {
            const thumbnailId = Number(req.params.id);
            if (isNaN(thumbnailId)) {
                this.sendError(res, { message: 'Invalid Thumbnail Id.' }, 400);
                return;
            }

            const thumbnails = await prisma.product_Thumbnail.findUnique({
                where: { id: thumbnailId },
                include: {
                    product: { select: { client_id: true } }
                }
            });

            if (!thumbnails) {
                this.sendError(res, { message: 'Thumbnail not found.' }, 404);
                return;
            }

            const clientId = thumbnails.product?.client_id;
            if (!clientId) {
                this.sendError(res, { message: 'Client not found for this Thumbnail.' }, 404);
                return;
            }

            if (thumbnails.thumbnail) {
                await deletedFileFromS3(thumbnails.thumbnail);
            }

            await prisma.product_Thumbnail.delete({ where: { id: thumbnailId }});

            const clientUsage = await prisma.client_Usage.findFirst({ where: { client_id: clientId } });
            if (clientUsage) {
                const currentUsage = parseFloat(clientUsage.storage_usage || '0');
                const fileSize = parseFloat(thumbnails.thumbnail_size || '0');
                const newUsage = Math.max(currentUsage - fileSize, 0);

                await prisma.client_Usage.update({
                    where: { id: clientUsage.id },
                    data: {
                        storage_usage: newUsage.toFixed(4),
                        updatedAt: new Date()
                    }
                });
            }
            this.sendResponse(res, { message: 'Thumbnail removed successfully.' });

        } catch (err) {
            this.sendError(res, err);
        }
    }

    // VIEW ARCHIVE PRODUCTS 
    public viewArchive = async (req: Request, res: Response) => {
        try {
            const findId = Number(req.params.id);
            const page = Number(req.query.page) || PAGINATION.DEFAULT_PAGE;
            const limit = Number(req.query.limit) || PAGINATION.DEFAULT_LIMIT;
            const skip = (page - 1) * limit;
            const search = (req.query.search as string || '').toLowerCase();
            const domain = req.query.domain;

            if (isNaN(findId)) {
                this.sendResponse(res, { message: 'Invalid user ID.'}, 400);
                return;
            }
            const findUser = await prisma.users.findUnique({
                where: { id: findId }, select: { id: true, role: true }
            });

            if (!findUser) {
                this.sendResponse(res, { message:  'User not found.' });
                return;
            }

            let productWhere: any = { is_archive: false };
            if (findUser.role !== 'admin') {
                productWhere.user_id = findId;
            }

            if (domain) {
                productWhere = {
                    AND: [
                        productWhere,
                        { domain: domain }
                    ]
                };
            }

            // Add search filter if any
            if (search) {
                productWhere = {
                    AND: [
                        productWhere,
                        {
                            OR: [
                                { name: { contains: search } },
                            ]
                        }
                    ]
                };
            }

            const product = await prisma.product.findMany({
                where: productWhere,
                skip,
                take: limit,
                orderBy: { id: 'desc' },
                select: {
                    id: true,
                    name: true,
                    category_id: true,
                    user_id: true,
                    role: true,
                    price_usd: true,
                    price_khr: true,
                    description: true,
                    status: true,
                    link: true,
                    category: {
                        select: {
                            id: true,
                            name: true,
                        }
                    },
                    attachments: {
                        select: {
                            id: true,
                            product_id: true,
                            file_name: true,
                            file_url: true,
                            file_size: true,
                            file_type: true,
                            extention: true,
                            external_link: true
                        }
                    },
                    thumbnails: {
                        select: {
                            id: true,
                            thumbnail: true,
                            thumbnail_size: true,
                            thumbnail_size_unit: true
                        }
                    }
                }
            });
            const total = await prisma.product.count({ where: productWhere });
            const totalPages = Math.ceil(total / limit);

            this.sendResponse(res, { 
                product,
                paginations: {
                    currentPage: page,
                    total,
                    limit,
                    totalPages
                }
            });

        } catch (err) {
            this.sendError(res, err)
        }
    };

    // RESTORE PRODUCTS
    public restoreArchive = async (req: Request, res: Response) => {
        try {
            const productId = Number(req.params.id);
            if (isNaN(productId)) {
                this.sendResponse(res, { message: "Invalid product ID." }, 400);
                return;
            };

            await prisma.product.update({
                where: { id: productId },
                data: { is_archive: true }
            });
            this.sendResponse(res, { message: 'Product restored archive successful.' });

        } catch (err) {
            this.sendError(res, err);            
        }
    };

    public archiveProduct = async (req: Request, res: Response) => {
        try {
            const productId = Number(req.params.id);
            if (isNaN(productId)) {
                this.sendResponse(res, { message: "Invalid product ID." }, 400);
                return;
            };

            await prisma.product.update({
                where: { id: productId },
                data: { is_archive: false }
            });
            this.sendResponse(res, { message: 'Product archive successful.' });

        } catch (err) {
            this.sendError(res, err);            
        }
    }
    
}

export default new ProductController();