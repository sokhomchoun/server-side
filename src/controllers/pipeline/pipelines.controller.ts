import { Request, Response } from "express";
import AdminController from "../AdminController";
import { TPipelines, TPipelineState, TSharePipelines } from "../../types";
import prisma from "../../config/prismaClient";
import { PAGINATION } from "../../enums/Pagination";
import GlobalSocketServer from "../../socket/GlobalSocketServer";

class PipelinesController extends AdminController {

    public addPipelineStage = async (req: Request, res: Response) => {
        try {
            const pipelineStates: TPipelineState = req.body;
            if (!pipelineStates.user_id) {
                this.sendError(res, { message: 'Invalid User ID.' }, 400);
                return;
            };
            if (!pipelineStates.pipeline_id) {
                this.sendError(res, { message: 'Pipeline not found' }, 404);
                return;
            }

            await prisma.pipeline_Stages.create({
                data: {
                    domain: pipelineStates.domain,
                    client_id: pipelineStates.client_id,
                    user_id: pipelineStates.user_id,
                    pipeline_id: pipelineStates.pipeline_id,
                    role: pipelineStates.role,
                    name: pipelineStates.name,
                    color: pipelineStates.color,
                    probability: pipelineStates.probability,
                    is_permanent: false,
                }
            });
            this.sendResponse(res, { message: 'PipelineState create successful,.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public getPipelineStage = async (req: Request, res: Response) => {
        try {
            const userId = Number(req.params.id);
            const pipelineId = Number(req.query.pipeline_id);
            const domain = req.query.domain as string;

            if (isNaN(userId)) {
                    this.sendError(res, { message: "Invalid user Id." }, 400);
                return;
            }

            if (isNaN(pipelineId)) {
                this.sendError(res, { message: "Invalid pipeline Id." }, 400);
                return;
            }

            const findUser = await prisma.users.findUnique({
                where: { id: userId },
                select: { id: true, role: true },
            });

            if (!findUser) {
                this.sendError(res, { message: "User not found." }, 404);
                return;
            }

            let whereClause: any = {};

            if (domain) {
                if (findUser.role === "admin") {
                    whereClause = {
                        domain,
                        OR: [
                            { is_permanent: true },        
                            { pipeline_id: pipelineId },    
                        ],
                    };
                } else {
                    whereClause = {
                        domain,
                        OR: [
                            { is_permanent: true },
                            { pipeline_id: pipelineId, user_id: userId },
                        ],
                    };
                }
            } else {
            whereClause =
                findUser.role === "admin"
                ? {
                    OR: [
                        { is_permanent: true },
                        { pipeline_id: pipelineId },
                    ],
                    }
                : {
                    OR: [
                        { is_permanent: true },
                        { pipeline_id: pipelineId, user_id: userId },
                    ],
                };
            }

            const data = await prisma.pipeline_Stages.findMany({
                where: whereClause,
                select: {
                    id: true,
                    user_id: true,
                    name: true,
                    color: true,
                    probability: true,
                    is_permanent: true,
                    order_stage: true,
                    pipeline_id: true,
                    user: {
                        select: { id: true, name: true },
                    },
                    pipeline: {
                        select: { id: true, name: true },
                    },
                },
                orderBy: [{ order_stage: "asc" }, { id: "desc" }],
            });
            this.sendResponse(res, data);

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public updatePipelineStage = async (req: Request, res: Response) => {
        try {
            const stageId = Number(req.params.id);
            const stages: TPipelineState = req.body;
            if (isNaN(stageId)) {
                this.sendError(res, { message: 'Invalid stage Id.' });
                return;
            }

            await prisma.pipeline_Stages.update({
                where: { id: stageId },
                data: {
                    name: stages.name,
                    color: stages.color,
                    probability: stages.probability
                }
            });
            this.sendResponse(res, { message: 'Pipeline stage update successful.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public deletePipelineStage = async (req: Request, res: Response) => {
        try {
            const stageId = Number(req.params.id);
            if (isNaN(stageId)) {
                this.sendError(res, { message: 'Invalid stage Id.' });
                return;
            }

            await prisma.pipeline_Stages.delete({ where: { id: stageId }});
            this.sendResponse(res, { message: 'Pipeline Stage deleted successful.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public orderStage = async (req: Request, res: Response) => {
        try {
            const updatedStages: { id: number; orderStage: number }[] = req.body;
            if (!Array.isArray(updatedStages) || updatedStages.length === 0) {
                this.sendError(res, "No stages provided.");
                return
            }

            for (const stage of updatedStages) {
                if (!stage.id) continue;

                await prisma.pipeline_Stages.update({
                    where: { id: stage.id },
                    data: { order_stage: stage.orderStage },
                });
            }
            this.sendResponse(res, { message: "Stage order updated successfully" });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public index = async (req: Request, res: Response) => {
        try {
            const userId = Number(req.params.id);
            const domain = req.query.domain as string | undefined;

            if (isNaN(userId)) {
                this.sendError(res, { message: 'Invalid user Id.' }, 400);
                return;
            }

            const findUser = await prisma.users.findUnique({ where: { id: userId }, select: { id: true, role: true, email: true }});
            if (!findUser) {
                this.sendError(res, { message: 'User not found.' }, 404);
                return;
            }

            let pipelineIdsShared: number[] = [];
            if (findUser.role !== 'admin') {
                const sharedRecords = await prisma.share_Pipelines.findMany({
                    where: {
                        OR: [
                            {
                                status_share: 'team',
                                email: findUser.email
                            },
                            {
                                status_share: 'public'
                            }
                        ],
                        ...(domain ? { domain } : {})
                    },
                    select: { pipeline_id: true }
                });
                pipelineIdsShared = sharedRecords.map(s => s.pipeline_id).filter(id => id != null) as number[];
            }

            let whereClause: any;
            if (findUser.role === 'admin') {
                whereClause = {};
            } else {
                whereClause = {
                    OR: [
                        { user_id: userId },
                        { id: { in: pipelineIdsShared } }
                    ]
                };
            }

            if (domain) { whereClause.domain = domain; }

            const pipelines = await prisma.pipelines.findMany({
                where: whereClause,
                select: {
                    id: true,
                    user_id: true,
                    name: true,
                    description: true,
                    is_shared: true,
                    user: {
                        select: {
                            id: true,
                            name: true,
                        }
                    },
                    sale_target: {
                        select: {
                            id: true,
                            period_type: true,
                            monthly_target_usd: true,
                            quarterly_target_usd: true,
                            yearly_target_usd: true,
                            monthly_target_khr: true,
                            quarterly_target_khr: true,
                            yearly_target_khr: true,
                            updatedAt: true,
                        }
                    },
                    _count: { select: { deals: true } },
                    share_pipelines: {
                        select: {
                            email: true,
                            status_share: true,
                            permission: true,
                            invited_by: true
                        }
                    },
                },
                orderBy: { id: 'desc' }
            });

            const dealsWhereClause: any = findUser.role === 'admin'
                ? {}
                : {
                    OR: [
                        { user_id: userId },
                        { pipeline_id: { in: pipelineIdsShared } }
                    ]
                };

            if (domain) { dealsWhereClause.domain = domain; }

            const groupedStages = await prisma.deals.groupBy({
                by: ['pipeline_id', 'stage_id'],
                where: dealsWhereClause,
                _count: true
            });

            const pipelineMap: Record<number, number> = {};
            groupedStages.forEach((entry) => {
                if (entry.pipeline_id !== null) {
                    pipelineMap[entry.pipeline_id] = (pipelineMap[entry.pipeline_id] || 0) + 1;
                }
            });

            const data = pipelines.map(p => ({
                ...p,
                totalStages: pipelineMap[p.id] || 0
            }));

            const TotalDeals = await prisma.deals.count({ where: dealsWhereClause });
            this.sendResponse(res, { pipelines: data, TotalDeals });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public store = async (req: Request, res: Response) => {
        try {
            const pipelines: TPipelines = req.body;
            if (!pipelines.user_id) {
                this.sendError(res, { message: 'User ID is required.'}, 400);
                return;
            }

            await prisma.pipelines.create({
                data: {
                    domain: pipelines.domain,
                    client_id: pipelines.client_id,
                    user_id: pipelines.user_id,
                    role: pipelines.role,
                    name: pipelines.name,
                    description: pipelines.description,
                    is_shared: false
                }
            });

            const clientUsage = await prisma.client_Usage.findFirst({ where: { client_id: pipelines.client_id }});
            if (clientUsage) {
                const currentPipelineUsage = parseInt(clientUsage.pipeline_usage || '0', 10);
                await prisma.client_Usage.update({
                    where: { id: clientUsage.id },
                    data: { pipeline_usage: String(currentPipelineUsage + 1) }
                });
            } else {
                await prisma.client_Usage.create({
                    data: {
                        client_id: pipelines.client_id,
                        pipeline_usage: '1',
                        user_usage: '0',
                        contact_usage: '0',
                        deal_usage: '0',
                        library_usage: '0',
                        storage_usage: '0',
                        type_storage: 'GB'
                    }
                });
            };
            this.sendResponse(res, { message: 'Pipeline created successful.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public update = async (req: Request, res: Response) => {
        try {
            const pipelineId = Number(req.params.id);
            const pipeline: TPipelines = req.body;

            if (isNaN(pipelineId)) {
                this.sendError(res, { message: 'Invalid pipeline ID.' }, 400);
                return;
            }

            const existingPipeline = await prisma.pipelines.findUnique({
                where: { id: pipelineId },
            });

            if (!existingPipeline) {
                this.sendError(res, { message: 'Pipeline not found.' }, 404);
                return;
            }

            if (existingPipeline.domain !== pipeline.domain) {
                this.sendError(res, { message: 'Cannot update pipeline: domain mismatch.' }, 403);
                return;
            }

            await prisma.pipelines.update({
                where: { id: pipelineId },
                data: {
                    name: pipeline.name,
                    description: pipeline.description,
                    updatedAt: new Date(),
                },
            });

            if (pipeline.salesTarget) {
                const existingTarget = await prisma.sale_Target.findFirst({
                    where: { pipeline_id: pipelineId },
                });

                if (existingTarget) {
                    await prisma.sale_Target.update({
                        where: { id: existingTarget.id },
                        data: {
                            monthly_target_usd: pipeline.salesTarget.monthly_target_usd,
                            quarterly_target_usd: pipeline.salesTarget.quarterly_target_usd,
                            yearly_target_usd: pipeline.salesTarget.yearly_target_usd,
                            monthly_target_khr: pipeline.salesTarget.monthly_target_khr,
                            quarterly_target_khr: pipeline.salesTarget.quarterly_target_khr,
                            yearly_target_khr: pipeline.salesTarget.yearly_target_khr,
                            period_type: pipeline.salesTarget.period_type,
                            status: pipeline.salesTarget.status
                        },
                    });
                } else {
                  await prisma.sale_Target.create({
                        data: {
                            domain: pipeline.salesTarget.domain,
                            client_id: Number(pipeline.salesTarget.client_id),
                            role: pipeline.salesTarget.role,
                            pipeline_id: pipelineId,
                            user_id: pipeline.salesTarget.user_id ?? 0,
                            period_type: pipeline.salesTarget?.period_type ?? "monthly",
                            monthly_target_usd: pipeline.salesTarget?.monthly_target_usd ?? 0,
                            quarterly_target_usd: pipeline.salesTarget?.quarterly_target_usd ?? 0,
                            yearly_target_usd: pipeline.salesTarget?.yearly_target_usd ?? 0,
                            monthly_target_khr: pipeline.salesTarget?.monthly_target_khr ?? 0,
                            quarterly_target_khr: pipeline.salesTarget?.quarterly_target_khr ?? 0,
                            yearly_target_khr: pipeline.salesTarget?.yearly_target_khr ?? 0,
                            status: pipeline.salesTarget.status
                        },
                    });
                }
            }
            this.sendResponse(res, { message: 'Pipeline updated successful.' })

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public pipelineLists = async (req: Request, res: Response) => {
        try {
            const userId = Number(req.params.id);
            const domain = req.query.domain;
            if (isNaN(userId)) {
                this.sendError(res, { message: 'Invalid user Id.' }, 400);
                return;
            }

            const findUser = await prisma.users.findUnique({
                where: { id: userId },
                select: { id: true, role: true }
            });

            if (!findUser) {
                this.sendError(res, { message: 'User not found.' }, 404);
                return;
            };

            const whereClause: any = findUser!.role === 'admin' ? {} : { user_id: userId };
            if (domain) { whereClause.domain = domain; };

            const data = await prisma.pipelines.findMany({
                where: whereClause,
                select: {
                    id: true,
                    user_id: true,
                    name: true,
                    user: {
                        select: {
                            id: true,
                            name: true
                        }
                    }
                }, orderBy: { id: 'desc' }
            });
            this.sendResponse(res, data);

        } catch (err) {
            this.sendError(res, err)
        }
    };

    public getProduct = async (req: Request, res: Response) => {
        try {
            const userId = Number(req.params.id);
            const domain = req.query.domain;
            const page = Number(req.query.page) || PAGINATION.DEFAULT_PAGE;
            const limit = Number(req.query.limit) || PAGINATION.DEFAULT_LIMIT;
            const skip = (page - 1) * limit;
            const search = (req.query.search as string || '').toLowerCase();

            if (isNaN(userId)) {
                this.sendError(res, { message: 'Invalid user Id.' }, 400);
                return;
            }

            const findUser = await prisma.users.findUnique({ where: { id: userId }, select: { id: true, role: true }});
            if (!findUser) {
                this.sendError(res, { message: 'User not found.' }, 404);
                return;
            };

            const whereClause: any = findUser!.role === 'admin' ? {} : { user_id: userId };
            whereClause.is_archive = true;
            
            if (domain) { whereClause.domain = domain; };

            if (search) {
                whereClause.name = {
                    contains: search,
                };
            }

            const product = await prisma.product.findMany({
                where: whereClause,
                orderBy: { id: 'desc' },
                skip,
                take: limit,
                select: {
                    id: true,
                    user_id: true,
                    name: true,
                    user: {
                        select: {
                            id: true,
                            name: true
                        }
                    }
                }
            });
            const total = await prisma.product.count({ where: whereClause });

            this.sendResponse(res, {
                product,
                paginations: {
                    currentPage: page,
                    total,
                    limit,
                    totalPages: Math.ceil(total / limit)
                }
            });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public getContact = async (req: Request, res: Response) => {
          try {
            const userId = Number(req.params.id);
            const domain = req.query.domain;
            const page = Number(req.query.page) || PAGINATION.DEFAULT_PAGE;
            const limit = Number(req.query.limit) || PAGINATION.DEFAULT_LIMIT;
            const skip = (page - 1) * limit;
            const search = (req.query.search as string || '').toLowerCase();

            if (isNaN(userId)) {
                this.sendError(res, { message: 'Invalid user Id.' }, 400);
                return;
            }

            const findUser = await prisma.users.findUnique({ where: { id: userId }, select: { id: true, role: true }});
            if (!findUser) {
                this.sendError(res, { message: 'User not found.' }, 404);
                return;
            };

            const whereClause: any = findUser!.role === 'admin' ? {} : { user_id: userId };
            whereClause.is_archive = true;
            if (domain) { whereClause.domain = domain; };

            if (search) {
                whereClause.OR = [
                    { name: { contains: search } },
                    { email: { contains: search } }
                ];
            }

            const contact = await prisma.contact.findMany({
                where: whereClause,
                orderBy: { id: 'desc' },
                skip,
                take: limit,
                select: {
                    id: true,
                    user_id: true,
                    name: true,
                    email: true,

                }
            });
            const total = await prisma.contact.count({ where: whereClause });

            this.sendResponse(res, {
                contact,
                paginations: {
                    currentPage: page,
                    total,
                    limit,
                    totalPages: Math.ceil(total / limit)
                }
            });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public inviteUser = async (req: Request, res: Response) => {
        try {
            const sharePipelines: TSharePipelines = req.body;

            if (!sharePipelines.email) {
                this.sendError(res, { message: "Email is required" }, 400);
                return;
            }

            const findUser = await prisma.users.findUnique({ where: { email: sharePipelines.email }, select: { id: true, domain: true }});
            if (!findUser) {
                this.sendError(res, { message: "User with this email does not exist" }, 404);
                return;
            }

            if (findUser.domain !== sharePipelines.domain) {
                this.sendError(res, { message: `Email ${sharePipelines.email} is not registered, Please create an account first.` }, 400);
                return;
            }

            await prisma.share_Pipelines.create({
                data: {
                    pipeline_id: Number(sharePipelines.pipeline_id),
                    domain: sharePipelines.domain,
                    client_id: sharePipelines.client_id,
                    invited_by: sharePipelines.user_id,
                    email: sharePipelines.email,
                    permission: sharePipelines.permission
                }
            });
            this.sendResponse(res, { message: 'User invited successfully.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public getUserInvite = async (req: Request, res: Response) => {
        try {
            const userId = Number(req.params.id);
            const domain = req.query.domain;
            const pipelineId = req.query.pipeline_id ? Number(req.query.pipeline_id) : null;

            if (isNaN(userId)) {
                this.sendError(res, { message: 'Invalid user Id.' }, 400);
                return;
            }

            const findUser = await prisma.users.findUnique({ where: { id: userId }, select: { id: true, role: true }});
            if (!findUser) {
                this.sendError(res, { message: 'User not found.' }, 404);
                return;
            };

            const whereClause: any = findUser!.role === 'admin' ? {} : { invited_by: userId };
            if (domain) { whereClause.domain = domain; };
            if (pipelineId) { whereClause.pipeline_id = pipelineId;}

            const userInvites = await prisma.share_Pipelines.findMany({
                where: whereClause,
                orderBy: { id: 'desc' },
                select: {
                    id: true,
                    pipeline_id: true,
                    status_share: true,
                    email: true,
                    permission: true,
                    invited_by: true,
                    users: {
                        select: {
                            id: true,
                            name: true
                        }
                    }
                },
            });

            const emails = userInvites.map(i => i.email);
            const users = await prisma.users.findMany({ where: { email: { in: emails }}, select: { id: true, name: true, email: true }});
            const data = userInvites.map(element => ({
                ...element,
                user: users.find(u => u.email === element.email)
            }));
            this.sendResponse(res, data);

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public deleteUserInvite = async (req: Request, res: Response) => {
        try {
            const pipelineId = Number(req.params.id);

            if (isNaN(pipelineId)) {
                this.sendError(res, { message: 'Pipeline not found.' });
                return;
            }
            await prisma.share_Pipelines.delete({ where: { id: pipelineId }});
            this.sendResponse(res, { message: 'Pipeline deleted successful.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public updateUserInvite = async (req: Request, res: Response) => {
        try {
            const shareId = Number(req.params.id);
            const shares: TSharePipelines = req.body;

            if (isNaN(shareId)) {
                this.sendError(res, { message: 'Pipeline not found.' }, 400);
                return;
            }
            await prisma.share_Pipelines.update({
                where: { id: shareId },
                data: {
                    permission: shares.permission
                }
            });
            this.sendResponse(res, { message: 'Permeission updated successful.' });
            
        } catch (err) {
            this.sendError(res, err);
        }
    };

    public share = async (req: Request, res: Response) => {
        try {
            const pipelineId = Number(req.params.id);
            const sharePipelines = req.body;

            if (isNaN(pipelineId)) {
                this.sendError(res, { message: 'Pipeline not found.' }, 400);
                return;
            }

            const statusShare = sharePipelines.status_share?.toLowerCase();
            if (statusShare === 'team') {
                await prisma.pipelines.update({ 
                    where: { id: pipelineId }, 
                    data: { is_shared: true } 
                });

                const existingEmails = await prisma.share_Pipelines.findMany({ 
                    where: { pipeline_id: pipelineId }, 
                    select: { email: true } 
                });

                const hasEmails = existingEmails.some(e => e.email && e.email.trim() !== '');
                if (!hasEmails) {
                    this.sendError(res, { message: 'No team members found. Please add at least one email before setting status to team.' }, 400);
                    return;
                }

                const sharedByUser = await prisma.users.findUnique({ 
                    where: { id: sharePipelines.user_id }, 
                    select: { name: true, email: true }
                });
                const sharedByName = sharedByUser?.name || sharedByUser?.email || 'Someone';

                const pipelineData = await prisma.pipelines.findUnique({
                    where: { id: pipelineId },
                    include: { 
                        sale_target: true,
                        share_pipelines: true,
                        _count: true,
                    },
                });

                for (const member of existingEmails) {
                    if (!member.email) continue; // skip empty emails
                    const socketId = GlobalSocketServer.getConnectedSocketByEmail(member.email);

                    const recipient = await prisma.users.findUnique({  
                        where: { email: member.email },
                        select: { id: true, email: true, domain: true }
                    });

                    if (socketId) {
                        GlobalSocketServer.getIO().to(socketId).emit('notification', {
                            message: `${sharedByName} has shared a pipeline with you.`,
                            timestamp: new Date(),
                            pipelineId
                        });

                        GlobalSocketServer.getIO().to(socketId).emit("pipeline_shared", {
                            pipeline_shared: pipelineData,
                            sharedBy: sharedByName,
                            timestamp: new Date(),
                        });
                    }

                    await prisma.notifications.create({
                        data: {
                            domain: recipient?.domain,
                            user_id: recipient?.id,
                            email: recipient?.email,
                            message: `${sharedByName} has shared a pipeline with you.`,
                            createdAt: new Date(),
                            updatedAt: new Date(),
                        }
                    });
                }
            }

            if (statusShare === 'public') {
                const existingShare = await prisma.share_Pipelines.findFirst({ where: { pipeline_id: pipelineId }});

                const pipelines = await prisma.pipelines.update({ 
                    where: { id: pipelineId }, 
                    data: { is_shared: true } 
                });

                if (existingShare) {
                    await prisma.share_Pipelines.update({ 
                        where: { id: existingShare.id }, 
                        data: { status_share: 'public' }
                    });

                } else {
                    await prisma.share_Pipelines.create({
                        data: {
                            pipeline_id: pipelineId,
                            email: '',
                            permission: 'viewer',
                            status_share: 'public',
                            client_id: sharePipelines.client_id,
                            invited_by: sharePipelines.user_id,
                            domain: sharePipelines.domain
                        }
                    });
                }

                const usersInDomain = await prisma.users.findMany({
                    where: { domain: sharePipelines.domain },
                    select: { id: true, email: true, domain: true } 
                });

                const pipelineData = await prisma.pipelines.findUnique({
                    where: { id: pipelineId },
                    include: { 
                        sale_target: true,
                        share_pipelines: true,
                        _count: true,
                    },
                });

                for (const user of usersInDomain) {
                    const socketId = GlobalSocketServer.getConnectedSocketByEmail(user.email);
                    if (socketId) {

                        GlobalSocketServer.getIO().to(socketId).emit("notification", {
                            pipelineId,
                            status: "public",
                            message: `${pipelines.name} has been shared publicly.`,
                            timestamp: new Date()
                        });

                        GlobalSocketServer.getIO().to(socketId).emit("pipeline_shared", {
                            pipeline_shared: pipelineData,
                            sharedBy: pipelines.name,
                            timestamp: new Date(),
                        });
                    }
                    await prisma.notifications.create({
                        data: {
                            domain: user?.domain,
                            user_id: user?.id,
                            email: user?.email,
                            message: `${pipelines.name} has shared a pipeline with you.`,
                            createdAt: new Date(),
                            updatedAt: new Date(),
                        }
                    });
                }
            }

            if (statusShare === 'private') {
                const pipelines = await prisma.pipelines.update({
                    where: { id: pipelineId },
                    data: { is_shared: false }
                });

                const currentShares = await prisma.share_Pipelines.findMany({ where: { pipeline_id: pipelineId }});

                for (const share of currentShares) {
                    if (share.status_share === 'public' && share.domain) {
                        // Notify all users in the domain
                        const usersInDomain = await prisma.users.findMany({
                            where: { domain: share.domain },
                            select: { id: true, email: true, domain: true }
                        });

                        for (const user of usersInDomain) {
                            const socketId = GlobalSocketServer.getConnectedSocketByEmail(user.email);
                            if (socketId) {
                                GlobalSocketServer.getIO().to(socketId).emit("notification", {
                                    pipelineId,
                                    status: "private",
                                    message: `Pipeline ${pipelines.name} has been to remove`,
                                    timestamp: new Date()
                                });
                            }

                            await prisma.notifications.create({
                                data: {
                                    domain: user.domain,
                                    user_id: user.id,
                                    email: user.email,
                                    message: `Pipeline ${pipelines.name} has been to remove`,
                                    createdAt: new Date(),
                                    updatedAt: new Date()
                                }
                            });
                        }

                    } else if (share.status_share === 'team' && share.email) {
                        // Notify team members only
                        const teamUser = await prisma.users.findUnique({
                            where: { email: share.email },
                            select: { id: true, email: true, domain: true }
                        });

                        if (teamUser) {
                            const socketId = GlobalSocketServer.getConnectedSocketByEmail(teamUser.email);
                            if (socketId) {
                                GlobalSocketServer.getIO().to(socketId).emit("notification", {
                                    pipelineId,
                                    status: "private",
                                   message: `Pipeline ${pipelines.name} has been to remove`,
                                    timestamp: new Date()
                                });
                            }

                            await prisma.notifications.create({
                                data: {
                                    domain: teamUser.domain,
                                    user_id: teamUser.id,
                                    email: teamUser.email,
                                    message: `Pipeline ${pipelines.name} has been to remove`,
                                    createdAt: new Date(),
                                    updatedAt: new Date()
                                }
                            });
                        }
                    }
                }
            }
            const statusToSet = statusShare === 'private' ? null : sharePipelines.status_share;
            await prisma.share_Pipelines.updateMany({ where: { pipeline_id: pipelineId }, data: { status_share: statusToSet }});
            this.sendResponse(res, { message: `Pipeline share ${statusShare} successful.` });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public delete = async (req: Request, res: Response) => {
        try {
            const pipelineId = Number(req.params.id);
            const domain = req.query.domain;

            if (isNaN(pipelineId)) {
                this.sendError(res, { message: 'Pipeline not found.' });
                return;
            }

            const pipeline = await prisma.pipelines.findUnique({
                where: { id: pipelineId },
                select: { client_id: true }
            });

            if (!pipeline) {
                this.sendError(res, { message: 'Pipeline not found.' }, 404);
                return;
            }

            await prisma.$transaction(async (tx) => {
                await tx.sale_Target.deleteMany({ where: { pipeline_id: pipelineId }});
                await tx.share_Pipelines.deleteMany({ where: { pipeline_id: pipelineId }});
                await tx.deals.deleteMany({ where: { pipeline_id: pipelineId }});
                await tx.pipelines.delete({ where: { id: pipelineId, domain: domain?.toString() }});

                const clientUsage = await tx.client_Usage.findFirst({ where: { client_id: pipeline.client_id }});
                if (clientUsage) {
                    const currentPipelineUsage = parseInt(clientUsage.pipeline_usage || '0', 10);
                    const newUsage = currentPipelineUsage > 0 ? currentPipelineUsage - 1 : 0;

                    await tx.client_Usage.update({
                        where: { id: clientUsage.id },
                        data: { pipeline_usage: String(newUsage) }
                    });
                }
            });
            this.sendResponse(res, { message: 'Pipeline deleted successfully.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };
    
}

export default new PipelinesController();