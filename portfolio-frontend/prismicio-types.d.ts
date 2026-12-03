import type * as prismic from "@prismicio/client";

type Simplify<T> = { [KeyType in keyof T]: T[KeyType] };


type PickContentRelationshipFieldData<
	TRelationship extends prismic.CustomTypeModelFetchCustomTypeLevel1 | prismic.CustomTypeModelFetchCustomTypeLevel2 | prismic.CustomTypeModelFetchGroupLevel1 | prismic.CustomTypeModelFetchGroupLevel2,
	TData extends Record<string, prismic.AnyRegularField | prismic.GroupField | prismic.NestedGroupField | prismic.SliceZone>,
	TLang extends string
> = |
	// Content relationship fields
	{
		[TSubRelationship in Extract<
			TRelationship["fields"][number], prismic.CustomTypeModelFetchContentRelationshipLevel1
		> as TSubRelationship["id"]]:
			ContentRelationshipFieldWithData<TSubRelationship["customtypes"], TLang>;
	} &
	// Group
	{
		[TGroup in Extract<
			TRelationship["fields"][number], prismic.CustomTypeModelFetchGroupLevel1 | prismic.CustomTypeModelFetchGroupLevel2
		> as TGroup["id"]]:
			TData[TGroup["id"]] extends prismic.GroupField<infer TGroupData>
				? prismic.GroupField<PickContentRelationshipFieldData<TGroup, TGroupData, TLang>>
				: never
	} &
	// Other fields
	{
		[TFieldKey in Extract<TRelationship["fields"][number], string>]:
			TFieldKey extends keyof TData ? TData[TFieldKey] : never;
	};

type ContentRelationshipFieldWithData<
	TCustomType extends readonly (prismic.CustomTypeModelFetchCustomTypeLevel1 | string)[] | readonly (prismic.CustomTypeModelFetchCustomTypeLevel2 | string)[],
	TLang extends string = string
> = {
	[ID in Exclude<TCustomType[number], string>["id"]]:
		prismic.ContentRelationshipField<
			ID,
			TLang,
			PickContentRelationshipFieldData<
				Extract<TCustomType[number], { id: ID }>,
				Extract<prismic.Content.AllDocumentTypes, { type: ID }>["data"],
				TLang
			>
		>
}[Exclude<TCustomType[number], string>["id"]];

type AboutmeDocumentDataSlicesSlice = TextBlockSlice

/**
 * Content for AboutMe documents
 */
interface AboutmeDocumentData {
	/**
	 * Slice Zone field in *AboutMe*
	 *
	 * - **Field Type**: Slice Zone
	 * - **Placeholder**: *None*
	 * - **API ID Path**: aboutme.slices[]
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/slices
	 */
	slices: prismic.SliceZone<AboutmeDocumentDataSlicesSlice>;/**
	 * Meta Title field in *AboutMe*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: A title of the page used for social media and search engines
	 * - **API ID Path**: aboutme.meta_title
	 * - **Tab**: SEO & Metadata
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	meta_title: prismic.KeyTextField;
	
	/**
	 * Meta Description field in *AboutMe*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: A brief summary of the page
	 * - **API ID Path**: aboutme.meta_description
	 * - **Tab**: SEO & Metadata
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	meta_description: prismic.KeyTextField;
	
	/**
	 * Meta Image field in *AboutMe*
	 *
	 * - **Field Type**: Image
	 * - **Placeholder**: *None*
	 * - **API ID Path**: aboutme.meta_image
	 * - **Tab**: SEO & Metadata
	 * - **Documentation**: https://prismic.io/docs/fields/image
	 */
	meta_image: prismic.ImageField<never>;
}

/**
 * AboutMe document from Prismic
 *
 * - **API ID**: `aboutme`
 * - **Repeatable**: `false`
 * - **Documentation**: https://prismic.io/docs/content-modeling
 *
 * @typeParam Lang - Language API ID of the document.
 */
export type AboutmeDocument<Lang extends string = string> = prismic.PrismicDocumentWithoutUID<Simplify<AboutmeDocumentData>, "aboutme", Lang>;

/**
 * Item in *CV → Extracurricular activities*
 */
export interface CvDocumentDataExtracurricularItem {
	/**
	 * Organisation field in *CV → Extracurricular activities*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Moment, KTH
	 * - **API ID Path**: cv.extracurricular[].org
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	org: prismic.KeyTextField;
	
	/**
	 * Role field in *CV → Extracurricular activities*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Head of Sales
	 * - **API ID Path**: cv.extracurricular[].title
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	title: prismic.KeyTextField;
	
	/**
	 * Location field in *CV → Extracurricular activities*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Stockholm, Sweden
	 * - **API ID Path**: cv.extracurricular[].location
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	location: prismic.KeyTextField;
	
	/**
	 * Start field in *CV → Extracurricular activities*
	 *
	 * - **Field Type**: Date
	 * - **Placeholder**: *None*
	 * - **API ID Path**: cv.extracurricular[].start
	 * - **Documentation**: https://prismic.io/docs/fields/date
	 */
	start: prismic.DateField;
	
	/**
	 * End field in *CV → Extracurricular activities*
	 *
	 * - **Field Type**: Date
	 * - **Placeholder**: *None*
	 * - **API ID Path**: cv.extracurricular[].end
	 * - **Documentation**: https://prismic.io/docs/fields/date
	 */
	end: prismic.DateField;
	
	/**
	 * Description field in *CV → Extracurricular activities*
	 *
	 * - **Field Type**: Rich Text
	 * - **Placeholder**: Bullet points
	 * - **API ID Path**: cv.extracurricular[].description
	 * - **Documentation**: https://prismic.io/docs/fields/rich-text
	 */
	description: prismic.RichTextField;
}

/**
 * Item in *CV → Certifications and courses*
 */
export interface CvDocumentDataCoursesItem {
	/**
	 * Label field in *CV → Certifications and courses*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Harvard X
	 * - **API ID Path**: cv.courses[].label
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	label: prismic.KeyTextField;
	
	/**
	 * Items field in *CV → Certifications and courses*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Machine Learning, R Basics, Visualization
	 * - **API ID Path**: cv.courses[].items
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	items: prismic.KeyTextField;
}

/**
 * Item in *CV → Skills*
 */
export interface CvDocumentDataSkillsItem {
	/**
	 * Label field in *CV → Skills*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Back-end
	 * - **API ID Path**: cv.skills[].label
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	label: prismic.KeyTextField;
	
	/**
	 * Items field in *CV → Skills*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Python, FastAPI, Django, PostgreSQL
	 * - **API ID Path**: cv.skills[].items
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	items: prismic.KeyTextField;
}

/**
 * Content for CV documents
 */
interface CvDocumentData {
	/**
	 * Position field in *CV*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Under your name, e.g. AI Engineer. Empty: your current job title
	 * - **API ID Path**: cv.position
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	position: prismic.KeyTextField;
	
	/**
	 * Address field in *CV*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Optional. The CV is public
	 * - **API ID Path**: cv.address
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	address: prismic.KeyTextField;
	
	/**
	 * Phone field in *CV*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Optional. The CV is public
	 * - **API ID Path**: cv.phone
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	phone: prismic.KeyTextField;
	
	/**
	 * Summary field in *CV*
	 *
	 * - **Field Type**: Rich Text
	 * - **Placeholder**: A few formal paragraphs
	 * - **API ID Path**: cv.summary
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/rich-text
	 */
	summary: prismic.RichTextField;
	
	/**
	 * References field in *CV*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Available upon request
	 * - **API ID Path**: cv.references
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	references: prismic.KeyTextField;/**
	 * Extracurricular activities field in *CV*
	 *
	 * - **Field Type**: Group
	 * - **Placeholder**: *None*
	 * - **API ID Path**: cv.extracurricular[]
	 * - **Tab**: Extracurricular
	 * - **Documentation**: https://prismic.io/docs/fields/repeatable-group
	 */
	extracurricular: prismic.GroupField<Simplify<CvDocumentDataExtracurricularItem>>;/**
	 * Certifications and courses field in *CV*
	 *
	 * - **Field Type**: Group
	 * - **Placeholder**: *None*
	 * - **API ID Path**: cv.courses[]
	 * - **Tab**: Courses and skills
	 * - **Documentation**: https://prismic.io/docs/fields/repeatable-group
	 */
	courses: prismic.GroupField<Simplify<CvDocumentDataCoursesItem>>;
	
	/**
	 * Skills field in *CV*
	 *
	 * - **Field Type**: Group
	 * - **Placeholder**: *None*
	 * - **API ID Path**: cv.skills[]
	 * - **Tab**: Courses and skills
	 * - **Documentation**: https://prismic.io/docs/fields/repeatable-group
	 */
	skills: prismic.GroupField<Simplify<CvDocumentDataSkillsItem>>;
}

/**
 * CV document from Prismic
 *
 * - **API ID**: `cv`
 * - **Repeatable**: `false`
 * - **Documentation**: https://prismic.io/docs/content-modeling
 *
 * @typeParam Lang - Language API ID of the document.
 */
export type CvDocument<Lang extends string = string> = prismic.PrismicDocumentWithoutUID<Simplify<CvDocumentData>, "cv", Lang>;

type FootercontentDocumentDataSlicesSlice = TextBlockSlice

/**
 * Content for footercontent documents
 */
interface FootercontentDocumentData {
	/**
	 * Slice Zone field in *footercontent*
	 *
	 * - **Field Type**: Slice Zone
	 * - **Placeholder**: *None*
	 * - **API ID Path**: footercontent.slices[]
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/slices
	 */
	slices: prismic.SliceZone<FootercontentDocumentDataSlicesSlice>;/**
	 * Meta Title field in *footercontent*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: A title of the page used for social media and search engines
	 * - **API ID Path**: footercontent.meta_title
	 * - **Tab**: SEO & Metadata
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	meta_title: prismic.KeyTextField;
	
	/**
	 * Meta Description field in *footercontent*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: A brief summary of the page
	 * - **API ID Path**: footercontent.meta_description
	 * - **Tab**: SEO & Metadata
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	meta_description: prismic.KeyTextField;
	
	/**
	 * Meta Image field in *footercontent*
	 *
	 * - **Field Type**: Image
	 * - **Placeholder**: *None*
	 * - **API ID Path**: footercontent.meta_image
	 * - **Tab**: SEO & Metadata
	 * - **Documentation**: https://prismic.io/docs/fields/image
	 */
	meta_image: prismic.ImageField<never>;
}

/**
 * footercontent document from Prismic
 *
 * - **API ID**: `footercontent`
 * - **Repeatable**: `false`
 * - **Documentation**: https://prismic.io/docs/content-modeling
 *
 * @typeParam Lang - Language API ID of the document.
 */
export type FootercontentDocument<Lang extends string = string> = prismic.PrismicDocumentWithoutUID<Simplify<FootercontentDocumentData>, "footercontent", Lang>;

/**
 * Item in *Home → Links*
 */
export interface HomeDocumentDataLinksItem {
	/**
	 * Label field in *Home → Links*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: GitHub
	 * - **API ID Path**: home.links[].label
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	label: prismic.KeyTextField;
	
	/**
	 * URL field in *Home → Links*
	 *
	 * - **Field Type**: Link
	 * - **Placeholder**: *None*
	 * - **API ID Path**: home.links[].url
	 * - **Documentation**: https://prismic.io/docs/fields/link
	 */
	url: prismic.LinkField<string, string, unknown, prismic.FieldState, never>;
}

/**
 * Item in *Home → Extra commands*
 */
export interface HomeDocumentDataTerminalCommandsItem {
	/**
	 * Command field in *Home → Extra commands*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: coffee
	 * - **API ID Path**: home.terminal_commands[].command
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	command: prismic.KeyTextField;
	
	/**
	 * Output field in *Home → Extra commands*
	 *
	 * - **Field Type**: Rich Text
	 * - **Placeholder**: What the terminal prints. One paragraph per line.
	 * - **API ID Path**: home.terminal_commands[].output
	 * - **Documentation**: https://prismic.io/docs/fields/rich-text
	 */
	output: prismic.RichTextField;
	
	/**
	 * Hidden from help field in *Home → Extra commands*
	 *
	 * - **Field Type**: Boolean
	 * - **Placeholder**: *None*
	 * - **Default Value**: false
	 * - **API ID Path**: home.terminal_commands[].hidden
	 * - **Documentation**: https://prismic.io/docs/fields/boolean
	 */
	hidden: prismic.BooleanField;
}

/**
 * Content for Home documents
 */
interface HomeDocumentData {
	/**
	 * Name field in *Home*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Robin Moreno Rinding
	 * - **API ID Path**: home.name
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	name: prismic.KeyTextField;
	
	/**
	 * Headline field in *Home*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: One line under your name
	 * - **API ID Path**: home.headline
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	headline: prismic.KeyTextField;
	
	/**
	 * Location field in *Home*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Stockholm, Sweden
	 * - **API ID Path**: home.location
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	location: prismic.KeyTextField;
	
	/**
	 * Avatar field in *Home*
	 *
	 * - **Field Type**: Image
	 * - **Placeholder**: *None*
	 * - **API ID Path**: home.avatar
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/image
	 */
	avatar: prismic.ImageField<never>;
	
	/**
	 * Email field in *Home*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Shown in the About window and used by the terminal
	 * - **API ID Path**: home.email
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	email: prismic.KeyTextField;
	
	/**
	 * CV field in *Home*
	 *
	 * - **Field Type**: Link to Media
	 * - **Placeholder**: Upload a PDF or paste a link
	 * - **API ID Path**: home.cv
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/link-to-media
	 */
	cv: prismic.LinkToMediaField<prismic.FieldState, never>;
	
	/**
	 * Links field in *Home*
	 *
	 * - **Field Type**: Group
	 * - **Placeholder**: *None*
	 * - **API ID Path**: home.links[]
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/repeatable-group
	 */
	links: prismic.GroupField<Simplify<HomeDocumentDataLinksItem>>;/**
	 * Greeting field in *Home*
	 *
	 * - **Field Type**: Rich Text
	 * - **Placeholder**: Shown when the terminal opens
	 * - **API ID Path**: home.terminal_greeting
	 * - **Tab**: Terminal
	 * - **Documentation**: https://prismic.io/docs/fields/rich-text
	 */
	terminal_greeting: prismic.RichTextField;
	
	/**
	 * Extra commands field in *Home*
	 *
	 * - **Field Type**: Group
	 * - **Placeholder**: *None*
	 * - **API ID Path**: home.terminal_commands[]
	 * - **Tab**: Terminal
	 * - **Documentation**: https://prismic.io/docs/fields/repeatable-group
	 */
	terminal_commands: prismic.GroupField<Simplify<HomeDocumentDataTerminalCommandsItem>>;/**
	 * Meta title field in *Home*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Robin Moreno Rinding
	 * - **API ID Path**: home.meta_title
	 * - **Tab**: SEO
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	meta_title: prismic.KeyTextField;
	
	/**
	 * Meta description field in *Home*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Shown in search results and link previews
	 * - **API ID Path**: home.meta_description
	 * - **Tab**: SEO
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	meta_description: prismic.KeyTextField;
}

/**
 * Home document from Prismic
 *
 * - **API ID**: `home`
 * - **Repeatable**: `false`
 * - **Documentation**: https://prismic.io/docs/content-modeling
 *
 * @typeParam Lang - Language API ID of the document.
 */
export type HomeDocument<Lang extends string = string> = prismic.PrismicDocumentWithoutUID<Simplify<HomeDocumentData>, "home", Lang>;

/**
 * Item in *ReusableExperience → skills*
 */
export interface ReusableexperienceDocumentDataSkillsItem {
	/**
	 * skill field in *ReusableExperience → skills*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: *None*
	 * - **API ID Path**: reusableexperience.skills[].skill
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	skill: prismic.KeyTextField;
}

/**
 * Content for ReusableExperience documents
 */
interface ReusableexperienceDocumentData {
	/**
	 * title field in *ReusableExperience*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: *None*
	 * - **API ID Path**: reusableexperience.title
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	title: prismic.KeyTextField;
	
	/**
	 * description field in *ReusableExperience*
	 *
	 * - **Field Type**: Rich Text
	 * - **Placeholder**: *None*
	 * - **API ID Path**: reusableexperience.description
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/rich-text
	 */
	description: prismic.RichTextField;
	
	/**
	 * start field in *ReusableExperience*
	 *
	 * - **Field Type**: Date
	 * - **Placeholder**: *None*
	 * - **API ID Path**: reusableexperience.start
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/date
	 */
	start: prismic.DateField;
	
	/**
	 * end field in *ReusableExperience*
	 *
	 * - **Field Type**: Date
	 * - **Placeholder**: *None*
	 * - **API ID Path**: reusableexperience.end
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/date
	 */
	end: prismic.DateField;
	
	/**
	 * active field in *ReusableExperience*
	 *
	 * - **Field Type**: Boolean
	 * - **Placeholder**: *None*
	 * - **Default Value**: false
	 * - **API ID Path**: reusableexperience.active
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/boolean
	 */
	active: prismic.BooleanField;
	
	/**
	 * skills field in *ReusableExperience*
	 *
	 * - **Field Type**: Group
	 * - **Placeholder**: *None*
	 * - **API ID Path**: reusableexperience.skills[]
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/repeatable-group
	 */
	skills: prismic.GroupField<Simplify<ReusableexperienceDocumentDataSkillsItem>>;
	
	/**
	 * institute field in *ReusableExperience*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: *None*
	 * - **API ID Path**: reusableexperience.institute
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	institute: prismic.KeyTextField;
	
	/**
	 * location field in *ReusableExperience*
	 *
	 * - **Field Type**: GeoPoint
	 * - **Placeholder**: *None*
	 * - **API ID Path**: reusableexperience.location
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/geopoint
	 */
	location: prismic.GeoPointField;/**
	 * CV title field in *ReusableExperience*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Formal title, e.g. Automation Engineer, Advanced Analytics & Intelligent Automation. Empty: the title
	 * - **API ID Path**: reusableexperience.cv_title
	 * - **Tab**: CV
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	cv_title: prismic.KeyTextField;
	
	/**
	 * CV location field in *ReusableExperience*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Stockholm, Sweden
	 * - **API ID Path**: reusableexperience.cv_location
	 * - **Tab**: CV
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	cv_location: prismic.KeyTextField;
	
	/**
	 * CV description field in *ReusableExperience*
	 *
	 * - **Field Type**: Rich Text
	 * - **Placeholder**: Formal bullet points for the CV. Empty: the description
	 * - **API ID Path**: reusableexperience.cv_description
	 * - **Tab**: CV
	 * - **Documentation**: https://prismic.io/docs/fields/rich-text
	 */
	cv_description: prismic.RichTextField;
	
	/**
	 * Hide from CV field in *ReusableExperience*
	 *
	 * - **Field Type**: Boolean
	 * - **Placeholder**: *None*
	 * - **Default Value**: false
	 * - **API ID Path**: reusableexperience.cv_hide
	 * - **Tab**: CV
	 * - **Documentation**: https://prismic.io/docs/fields/boolean
	 */
	cv_hide: prismic.BooleanField;
}

/**
 * ReusableExperience document from Prismic
 *
 * - **API ID**: `reusableexperience`
 * - **Repeatable**: `true`
 * - **Documentation**: https://prismic.io/docs/content-modeling
 *
 * @typeParam Lang - Language API ID of the document.
 */
export type ReusableexperienceDocument<Lang extends string = string> = prismic.PrismicDocumentWithUID<Simplify<ReusableexperienceDocumentData>, "reusableexperience", Lang>;

/**
 * Item in *SideProject → externalurls*
 */
export interface SideprojectDocumentDataExternalurlsItem {
	/**
	 * externalurl field in *SideProject → externalurls*
	 *
	 * - **Field Type**: Link
	 * - **Placeholder**: *None*
	 * - **API ID Path**: sideproject.externalurls[].externalurl
	 * - **Documentation**: https://prismic.io/docs/fields/link
	 */
	externalurl: prismic.LinkField<string, string, unknown, prismic.FieldState, never>;
}

/**
 * Content for SideProject documents
 */
interface SideprojectDocumentData {
	/**
	 * image field in *SideProject*
	 *
	 * - **Field Type**: Image
	 * - **Placeholder**: *None*
	 * - **API ID Path**: sideproject.image
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/image
	 */
	image: prismic.ImageField<never>;
	
	/**
	 * title field in *SideProject*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: *None*
	 * - **API ID Path**: sideproject.title
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	title: prismic.KeyTextField;
	
	/**
	 * description field in *SideProject*
	 *
	 * - **Field Type**: Rich Text
	 * - **Placeholder**: *None*
	 * - **API ID Path**: sideproject.description
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/rich-text
	 */
	description: prismic.RichTextField;
	
	/**
	 * externalurls field in *SideProject*
	 *
	 * - **Field Type**: Group
	 * - **Placeholder**: *None*
	 * - **API ID Path**: sideproject.externalurls[]
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/repeatable-group
	 */
	externalurls: prismic.GroupField<Simplify<SideprojectDocumentDataExternalurlsItem>>;
	
	/**
	 * start field in *SideProject*
	 *
	 * - **Field Type**: Date
	 * - **Placeholder**: *None*
	 * - **API ID Path**: sideproject.start
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/date
	 */
	start: prismic.DateField;
	
	/**
	 * end field in *SideProject*
	 *
	 * - **Field Type**: Date
	 * - **Placeholder**: *None*
	 * - **API ID Path**: sideproject.end
	 * - **Tab**: Main
	 * - **Documentation**: https://prismic.io/docs/fields/date
	 */
	end: prismic.DateField;/**
	 * Show on CV field in *SideProject*
	 *
	 * - **Field Type**: Boolean
	 * - **Placeholder**: *None*
	 * - **Default Value**: false
	 * - **API ID Path**: sideproject.cv_show
	 * - **Tab**: CV
	 * - **Documentation**: https://prismic.io/docs/fields/boolean
	 */
	cv_show: prismic.BooleanField;
	
	/**
	 * CV organisation field in *SideProject*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Who it was for, e.g. Antler. Empty: the title
	 * - **API ID Path**: sideproject.cv_org
	 * - **Tab**: CV
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	cv_org: prismic.KeyTextField;
	
	/**
	 * CV role field in *SideProject*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Your role, e.g. CTO, Fullstack Developer
	 * - **API ID Path**: sideproject.cv_title
	 * - **Tab**: CV
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	cv_title: prismic.KeyTextField;
	
	/**
	 * CV location field in *SideProject*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Stockholm, Sweden
	 * - **API ID Path**: sideproject.cv_location
	 * - **Tab**: CV
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	cv_location: prismic.KeyTextField;
	
	/**
	 * CV description field in *SideProject*
	 *
	 * - **Field Type**: Rich Text
	 * - **Placeholder**: Formal bullet points for the CV. Empty: the description
	 * - **API ID Path**: sideproject.cv_description
	 * - **Tab**: CV
	 * - **Documentation**: https://prismic.io/docs/fields/rich-text
	 */
	cv_description: prismic.RichTextField;
	
	/**
	 * CV skills field in *SideProject*
	 *
	 * - **Field Type**: Text
	 * - **Placeholder**: Comma-separated, e.g. TypeScript, Mapbox, Node.js
	 * - **API ID Path**: sideproject.cv_skills
	 * - **Tab**: CV
	 * - **Documentation**: https://prismic.io/docs/fields/text
	 */
	cv_skills: prismic.KeyTextField;
}

/**
 * SideProject document from Prismic
 *
 * - **API ID**: `sideproject`
 * - **Repeatable**: `true`
 * - **Documentation**: https://prismic.io/docs/content-modeling
 *
 * @typeParam Lang - Language API ID of the document.
 */
export type SideprojectDocument<Lang extends string = string> = prismic.PrismicDocumentWithUID<Simplify<SideprojectDocumentData>, "sideproject", Lang>;

export type AllDocumentTypes = AboutmeDocument | CvDocument | FootercontentDocument | HomeDocument | ReusableexperienceDocument | SideprojectDocument;

/**
 * Primary content in *TextBlock → Default → Primary*
 */
export interface TextBlockSliceDefaultPrimary {
	/**
	 * TextBlock field in *TextBlock → Default → Primary*
	 *
	 * - **Field Type**: Rich Text
	 * - **Placeholder**: *None*
	 * - **API ID Path**: text_block.default.primary.textblock
	 * - **Documentation**: https://prismic.io/docs/fields/rich-text
	 */
	textblock: prismic.RichTextField;
}

/**
 * Default variation for TextBlock Slice
 *
 * - **API ID**: `default`
 * - **Description**: Default
 * - **Documentation**: https://prismic.io/docs/slices
 */
export type TextBlockSliceDefault = prismic.SharedSliceVariation<"default", Simplify<TextBlockSliceDefaultPrimary>, never>;

/**
 * Slice variation for *TextBlock*
 */
type TextBlockSliceVariation = TextBlockSliceDefault

/**
 * TextBlock Shared Slice
 *
 * - **API ID**: `text_block`
 * - **Description**: TextBlock
 * - **Documentation**: https://prismic.io/docs/slices
 */
export type TextBlockSlice = prismic.SharedSlice<"text_block", TextBlockSliceVariation>;

declare module "@prismicio/client" {
	interface CreateClient {
		(repositoryNameOrEndpoint: string, options?: prismic.ClientConfig): prismic.Client<AllDocumentTypes>;
	}
	
	interface CreateWriteClient {
		(repositoryNameOrEndpoint: string, options: prismic.WriteClientConfig): prismic.WriteClient<AllDocumentTypes>;
	}
	
	interface CreateMigration {
		(): prismic.Migration<AllDocumentTypes>;
	}
	
	namespace Content {
		export type {
			AboutmeDocument,
			AboutmeDocumentData,
			AboutmeDocumentDataSlicesSlice,
			CvDocument,
			CvDocumentData,
			CvDocumentDataExtracurricularItem,
			CvDocumentDataCoursesItem,
			CvDocumentDataSkillsItem,
			FootercontentDocument,
			FootercontentDocumentData,
			FootercontentDocumentDataSlicesSlice,
			HomeDocument,
			HomeDocumentData,
			HomeDocumentDataLinksItem,
			HomeDocumentDataTerminalCommandsItem,
			ReusableexperienceDocument,
			ReusableexperienceDocumentData,
			ReusableexperienceDocumentDataSkillsItem,
			SideprojectDocument,
			SideprojectDocumentData,
			SideprojectDocumentDataExternalurlsItem,
			AllDocumentTypes,
			TextBlockSlice,
			TextBlockSliceDefaultPrimary,
			TextBlockSliceVariation,
			TextBlockSliceDefault
		}
	}
}